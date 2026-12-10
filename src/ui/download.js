// SPDX-License-Identifier: GPL-3.0-or-later
/** Dem Browser etwas als Datei zum Herunterladen geben. */
export function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
