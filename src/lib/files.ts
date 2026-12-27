import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Opens the share sheet, so the file can be saved, emailed or sent to another app. */
export async function shareFile(name: string, text: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(text);
  await shareAsync(file.uri, {
    mimeType,
    UTI: mimeType === 'text/csv' ? 'public.comma-separated-values-text' : 'public.data',
    dialogTitle: 'Export data',
  });
}

/** Lets you choose a file and returns its text, or null if you back out. */
export async function pickText(): Promise<string | null> {
  // No type filter: Android often doesn't recognise .json files and would grey them out.
  const picked = await File.pickFileAsync({ multipleFiles: false });
  return picked.canceled ? null : picked.result.text();
}
