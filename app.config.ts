import { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = process.env.APP_VARIANT === "debug" ? "debug" : "production";
  const isDebug = variant === "debug";

  return {
    ...config,
    name: isDebug ? "Saddhamma (Debug)" : "Saddhamma",
    slug: config.slug ?? "Saddhamma",
    scheme: isDebug ? "saddhamma-debug" : "saddhamma",
    ios: {
      ...config.ios,
      bundleIdentifier: isDebug ? "in.saddhamma.debug" : "in.saddhamma",
    },
    android: {
      ...config.android,
      package: isDebug ? "in.saddhamma.debug" : "in.saddhamma",
    },
    extra: {
      ...config.extra,
      appVariant: variant,
    },
  };
};
