/**
 * App variants (https://docs.expo.dev/build-reference/variants/). app.json holds the config;
 * this only changes what has to differ so a development build installs next to the release one:
 *
 *   APP_VARIANT=development  →  "PolyPocket Dev", com.lexfuller.polypocket.dev, polypocket-dev://
 *   (unset)                  →  "PolyPocket",     com.lexfuller.polypocket,     polypocket://
 *
 * The npm scripts set it (npm start / npm run android use development; npm run android:release
 * doesn't). Android/iOS folders are generated for one variant at a time, so switching variants
 * regenerates them (the scripts run prebuild --clean).
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

const IS_DEV = process.env.APP_VARIANT === 'development';

export default ({ config }: ConfigContext): ExpoConfig => {
  const base = config as ExpoConfig;
  if (!IS_DEV) return base;
  return {
    ...base,
    name: 'PolyPocket Dev',
    // Its own link scheme, so a share QR code made in one app opens that app.
    scheme: 'polypocket-dev',
    ios: { ...base.ios, bundleIdentifier: 'com.lexfuller.polypocket.dev' },
    android: { ...base.android, package: 'com.lexfuller.polypocket.dev' },
  };
};
