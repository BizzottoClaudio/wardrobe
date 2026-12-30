import path from "node:path";

/**
 * True for paths containing `.google-drive` only. The Drive sync worker uses
 * it as a positive assertion ("this directory is Drive's private state").
 */
export function hasGoogleDrivePrivatePathComponent(value) {
  return path.resolve(value).split(path.sep).some((component) => component.toLowerCase() === ".google-drive");
}
