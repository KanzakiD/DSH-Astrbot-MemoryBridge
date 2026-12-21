/**
 * 入库前脱敏：正则清洗常见密钥凭据与个人信息。
 * 命中片段替换为 [REDACTED:<类型>]，只洗内容、不改结构。
 */

const PATTERNS = [
  // OpenAI/DeepSeek 风格 API Key
  [/sk-[A-Za-z0-9_-]{16,}/g, '[REDACTED:api-key]'],
  // Bearer token
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, 'Bearer [REDACTED:token]'],
  // GitHub token（ghp / gho / ghu / ghr / ghs）
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, '[REDACTED:github-token]'],
  // AWS Access Key
  [/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED:aws-key]'],
  // PEM 私钥
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED:private-key]'],
  // 中国大陆手机号
  [/(?<!\d)1[3-9]\d{9}(?!\d)/g, '[REDACTED:phone]'],
  // 18 位身份证号
  [/(?<!\d)\d{17}[\dXx](?!\d)/g, '[REDACTED:id-card]'],
  // key=value 赋值（password/token/secret/apikey 等）
  [/(password|passwd|pwd|token|secret|apikey|api_key|access_key)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]'],
];

export function redactText(text) {
  let out = String(text ?? '');
  for (const [re, replacement] of PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
}
