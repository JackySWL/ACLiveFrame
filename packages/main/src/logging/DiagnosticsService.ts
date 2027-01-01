import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { app } from 'electron';
import { getLogManager } from './LogManager';
import { DatabaseManager } from '../persistence/DatabaseManager';
import { ConfigManager } from '../config/ConfigManager';


export function diagnosticSummary(logs: any[]){
  const counts={info:0,warn:0,error:0,debug:0}
  for (const item of logs) if (typeof item?.level==='string' && Object.hasOwn(counts,item.level))counts[item.level as keyof typeof counts]++
  return {format:1,platform:os.platform(),arch:os.arch(),cpuCount:os.cpus().length,
    totalMemoryMiB:Math.round(os.totalmem()/1048576),freeMemoryMiB:Math.round(os.freemem()/1048576),
    node:process.version,electron:process.versions.electron,version:app.getVersion(),recentLogCounts:counts}
}

export class DiagnosticsService {
  private readonly logManager = getLogManager();
  private readonly outputDir: string;

  constructor(
    private readonly databaseManager: DatabaseManager,
    private readonly configManager: ConfigManager
  ) {
    this.outputDir = path.join(app.getPath('userData'), 'diagnostics');
    this.ensureOutputDirectory();
  }

  private ensureOutputDirectory(): void {
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  public getRecentLogs(limit: number = 100, level?: 'info' | 'error' | 'warn' | 'debug'): any[] {
    const logs = this.logManager.getRecentLogs(limit);
    return level ? logs.filter((l: any) => l.level === level) : logs;
  }

  /**
   * 生成诊断包
   */
  async generateDiagnosticPackage(): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const packageFileName = `diagnostic-package-${timestamp}.zip`;
    const packagePath = path.join(this.outputDir, packageFileName);

    try {
      this.logManager.addLog('diagnostics', 'Starting diagnostic package generation', 'info');

      // 收集诊断信息
      const diagnosticData=diagnosticSummary(this.logManager.getRecentLogs(500));
      // 创建ZIP文件
      const archiver = require('archiver') as typeof import('archiver');
      const archive = new archiver.ZipArchive({ zlib: { level: 5 } });

      const output = fs.createWriteStream(packagePath,{flags:'wx'});
      return new Promise((resolve, reject) => {
        let settled=false;
        const fail=(err:Error)=>{
          if(settled)return;
          settled=true;output.destroy();archive.abort();reject(err);
        };
        output.once('error',fail);
        output.once('close', () => {
          if(settled)return;
          if(!output.writableFinished)return fail(Error('诊断包未写完'));
          settled=true;
          this.logManager.addLog('diagnostics', `Diagnostic package created: ${packagePath} (${archive.pointer()} bytes)`, 'info');
          resolve(packagePath);
        });

        archive.on('error', (err: any) => {
          this.logManager.addLog('diagnostics', `Failed to create diagnostic package: ${err.message}`, 'error');
          fail(err);
        });

        archive.pipe(output);

        // 添加诊断数据JSON文件
        archive.append(JSON.stringify(diagnosticData, null, 2), { name: 'diagnostic-data.json' });

        void archive.finalize().catch(fail);
      });

    } catch (error: any) {
      this.logManager.addLog('diagnostics', `Failed to generate diagnostic package: ${error}`, 'error');
      throw error;
    }
  }

  async cleanupOldPackages(maxAge: number = 7 * 24 * 60 * 60 * 1000): Promise<void> {
    try {
      const files = fs.readdirSync(this.outputDir);
      const now = Date.now();

      for (const file of files) {
        if (file.startsWith('diagnostic-package-') && file.endsWith('.zip')) {
          const filePath = path.join(this.outputDir, file);
          const stats = fs.statSync(filePath);
          
          if (now - stats.mtime.getTime() > maxAge) {
            fs.unlinkSync(filePath);
            this.logManager.addLog('diagnostics', `Cleaned up old diagnostic package: ${file}`, 'info');
          }
        }
      }
    } catch (error: any) {
      this.logManager.addLog('diagnostics', `Failed to cleanup old packages: ${error}`, 'warn');
    }
  }
}