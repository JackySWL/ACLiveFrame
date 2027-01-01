using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Collections.Generic;
[assembly: AssemblyTitle("ACLiveFrame 社区版内部测试安装程序")]
[assembly: AssemblyVersion("2.10.2.1")]
static class Setup {
    static string Title="ACLiveFrame · 仅供内部测试";
    static string Version=BuildInfo.Version;
    static string Hash(Stream s) {
        using (var sha=SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(s)).Replace("-","").ToLowerInvariant();
    }
    static void Unpack(string dir) {
        if (Directory.Exists(dir) || File.Exists(dir)) throw new IOException("目标版本目录已存在，请先核对并保留旧版本。");
        string prefix=Path.GetFullPath(dir)+Path.DirectorySeparatorChar;
        if(prefix.Length>130)throw new IOException("安装路径过长，请使用免安装版并解压到较短路径。");
        using(Stream bytes=Assembly.GetExecutingAssembly().GetManifestResourceStream("portable.zip")){
            if (bytes==null || Hash(bytes)!=BuildInfo.Hash) throw new IOException("安装包完整性检查失败。");
            bytes.Position=0;
            var files=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using (var z=new ZipArchive(bytes,ZipArchiveMode.Read,false,Encoding.UTF8)){
                foreach(var entry in z.Entries){
                    string name=entry.FullName;
                    string target=Path.GetFullPath(Path.Combine(dir,name));
                    if (name.Contains(":")||name.Contains("\\")||Path.IsPathRooted(name)||!target.StartsWith(prefix,StringComparison.OrdinalIgnoreCase)||!files.Add(target))throw new InvalidDataException("程序路径无效。");
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    using(var src=entry.Open())using(var output=new FileStream(target,FileMode.CreateNew,FileAccess.Write,FileShare.None))src.CopyTo(output);
                    if(new FileInfo(target).Length!=entry.Length)throw new IOException("文件不完整。");
                }
            }
        }
        foreach(string name in new[]{"ACLiveFrame.exe","NOTICE.md","resources/app/package.json","resources/app/packages/main/dist/index.cjs"})
            if(!File.Exists(Path.Combine(dir,name)))throw new InvalidDataException("程序文件不完整。");
    }
    static void Link(string location,string dir) {
        var type=Type.GetTypeFromProgID("WScript.Shell",true);
        dynamic sh=Activator.CreateInstance(type);
        if(File.Exists(location))throw new IOException("同名快捷方式已存在，已保留。");
        dynamic lnk=sh.CreateShortcut(location);
        lnk.TargetPath=Path.Combine(dir,"ACLiveFrame.exe");
        lnk.WorkingDirectory=dir;
        lnk.Description=Title;
        lnk.Save();
    }
    [STAThread]
    static int Main(string[] args){
        bool verify=args.Length==1&&args[0]=="--verify";
        string id=Guid.NewGuid().ToString("N").Substring(0,12);
        string parent=verify?Path.Combine(Path.GetTempPath(),"setup-check-"+id):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","ACLiveFrame-Phase6-Internal");
        string folder=Path.Combine(parent,Version), staging=Path.Combine(parent,"stage-"+id);
        try{
            if(!verify&&MessageBox.Show("安装社区修改版 "+Version+"？\n\n仅安装到当前用户目录，保留旧版并添加开始菜单快捷方式。\n"+folder+"\n\n尚未签名，未完成实播验收。安装后不会自动启动、登录或推流。",Title,MessageBoxButtons.OKCancel,MessageBoxIcon.Information,MessageBoxDefaultButton.Button2)!=DialogResult.OK)return 0;
            if(Directory.Exists(folder))throw new IOException("此版本已安装。请从开始菜单打开，或先保留原目录后重试。");
            Unpack(staging);
            Directory.Move(staging,folder);
            string menu=verify?parent:Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            string shortcut=Path.Combine(menu,"ACLiveFrame 内测 "+Version+".lnk");
            string notice="";
            try{Link(shortcut,folder);}
            catch(Exception){if(verify)throw; notice="快捷方式未创建，请直接打开文件夹中的 ACLiveFrame.exe。\n";}
            if(!verify)MessageBox.Show(notice+"程序已安装到\n"+folder+"\n请先阅读「使用与回退.md」。",Title);
            return 0;
        }catch(Exception e){
            if(verify) File.WriteAllText(Path.Combine(Path.GetTempPath(),"setup-check-"+id+".txt"),e.GetType()+": "+e.Message);
            else MessageBox.Show(e.Message+"\n旧版与用户资料将保留。若有未完成的 stage 目录，可在退出后检查。",Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
