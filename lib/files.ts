export const MAX_FILE_BYTES = 18 * 1024 * 1024;
export const MAX_TEXT_CHARS = 400_000;

const OFFICE_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]);

export function describeBytes(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateFiles(files: File[]): { accepted: File[]; errors: string[] } {
  const accepted: File[] = [];
  const errors: string[] = [];

  for (const file of files) {
    const officeName = /\.(pptx|ppt|docx|doc)$/i.test(file.name);
    if (OFFICE_TYPES.has(file.type) || officeName) {
      errors.push(`${file.name} is an Office file. Export it to PDF or paste the text.`);
      continue;
    }
    if (file.size === 0) {
      errors.push(`${file.name} is empty.`);
      continue;
    }
    if (file.size > MAX_FILE_BYTES) {
      errors.push(
        `${file.name} is ${describeBytes(file.size)}. Keep each file under 18 MB, or paste the pages you need.`
      );
      continue;
    }
    accepted.push(file);
  }

  return { accepted, errors };
}

export function clipExtractedText(text: string, fileName: string): string {
  if (text.length <= MAX_TEXT_CHARS) return text;
  return `${text.slice(0, MAX_TEXT_CHARS)}\n\n[Truncated: ${fileName} was longer than ${MAX_TEXT_CHARS.toLocaleString()} characters.]`;
}
