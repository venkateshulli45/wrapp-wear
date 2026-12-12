/** Image URLs next/image may load: uploaded photos and the bundled seed samples. */
export function isServableImage(src: string | null | undefined): src is string {
  return Boolean(src) && /^\/(media|seed)\/[\w.-]+$/.test(src as string) && !(src as string).includes('..');
}
