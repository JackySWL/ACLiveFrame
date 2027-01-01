'use strict';
// Only expose short, user-facing error fields. A raw platform response can contain
// a signed push URL, cookies or other account data.
function messageFrom(body, secrets) {
    for (const row of [body, body?.data, body?.error]) {
        if (!row || typeof row !== 'object') continue;
        for (const key of ['error_msg', 'errorMsg', 'errorMessage', 'msg', 'message', 'error']) {
            if (typeof row[key] !== 'string') continue;
            const text = row[key].replace(/[\s\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
            if (!text || text.length > 160 || /^(?:unknown(?: error)?|未知错误|error|ok|success|null)$/i.test(text)) continue;
            if (/[:][/][/]|%[0-9a-f]{2}|[<>={}\[\]\\]|cookie|authorization|bearer|token|password|api_st|stream(?:name|key)|signature|[a-z0-9_+-]{24}|\d{9,}/i.test(text)) continue;
            if (secrets.some(value => typeof value === 'string' && value.length >= 4 && text.includes(value))) continue;
            return text;
        }
    }
    return '';
}
function startError(body, secrets, httpCode) {
    const code = [body?.result, body?.code, body?.error_code, body?.errorCode, body?.data?.code]
        .find(value => ['string', 'number'].includes(typeof value) && /^-?\d{1,8}$/.test(String(value)));
    const label = code !== undefined ? '（平台码 ' + code + '）'
        : /^[45]\d\d$/.test(String(httpCode)) ? '（HTTP ' + httpCode + '）' : '';
    const message = messageFrom(body, secrets)
        || (body?.result === 1 || body?.result === '1' ? '成功回执缺少有效直播场次'
            : body && typeof body === 'object' ? '平台未提供可显示的原因' : '未收到有效的开播回执');
    return '开播未确认' + label + '，' + message;
}
function liveIdFrom(data) {
    for (const value of [data?.liveId, data?.liveID]) {
        if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
        if (typeof value === 'string' && /^[\w.-]{1,128}$/.test(value) && !/^(?:0+|[.]+|null|undefined|false|true)$/i.test(value)) return value;
    }
    return '';
}
module.exports = { startError, liveIdFrom };
