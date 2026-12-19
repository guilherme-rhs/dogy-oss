export const AUTH_THROTTLER = 'auth';
export const UNFURL_THROTTLER = 'integration-unfurl';
export const UNSPLASH_THROTTLER = 'unsplash';
export const LINK_PREVIEW_THROTTLER = 'link-preview';

// Every named throttler must appear here; spread it in @SkipThrottle and re-enable per name with false.
export const ALL_NAMED_THROTTLERS_SKIPPED: Record<string, boolean> = {
  [AUTH_THROTTLER]: true,
  [UNFURL_THROTTLER]: true,
  [UNSPLASH_THROTTLER]: true,
  [LINK_PREVIEW_THROTTLER]: true,
};
