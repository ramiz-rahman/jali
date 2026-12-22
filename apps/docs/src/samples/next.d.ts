/** What the samples use of Next.js, which this site doesn't install. */
declare module "next/navigation" {
  export function useSearchParams(): URLSearchParams;
}
