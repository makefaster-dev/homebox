/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CompileError, MessageContext } from "vue-i18n";
import { createI18n } from "vue-i18n";
import { IntlMessageFormat } from "intl-messageformat";

export default defineNuxtPlugin(async ({ vueApp }) => {
  const loaders = localeLoaders();

  function checkDefaultLanguage() {
    let matched = null;
    const languages = Object.getOwnPropertyNames(loaders);
    const matching = navigator.languages.filter(lang => languages.some(l => l.toLowerCase() === lang.toLowerCase()));
    if (matching.length > 0) {
      matched = matching[0];
    }
    if (!matched) {
      languages.forEach(lang => {
        const languagePartials = navigator.language.split("-")[0];
        if (lang.toLowerCase() === languagePartials) {
          matched = lang;
        }
      });
    }
    return matched;
  }

  const loadMessages = async (code: string) => {
    const mod: any = await loaders[code]();
    return mod.default ?? mod;
  };

  const preferences = useViewPreferences();
  const locale = preferences.value.language || checkDefaultLanguage() || "en";

  // Only the active locale (plus the fallback) is loaded at boot; the other
  // catalogs stay in their own lazy chunks. Every locale still gets an entry
  // so the full list remains visible to pickers via availableLocales.
  const messages: Record<string, any> = {};
  for (const code of Object.keys(loaders)) {
    messages[code] = {};
  }
  messages.en = await loadMessages("en");
  if (locale !== "en" && loaders[locale]) {
    messages[locale] = await loadMessages(locale);
  }

  const loaded = new Set(["en", locale]);

  const i18n = createI18n({
    fallbackLocale: "en",
    globalInjection: true,
    legacy: false,
    locale,
    messageCompiler,
    messages,
  });
  vueApp.use(i18n);

  watch(
    () => preferences.value.language,
    async language => {
      if (!language) {
        return;
      }

      if (!loaded.has(language) && loaders[language]) {
        loaded.add(language);
        i18n.global.setLocaleMessage(language, await loadMessages(language));
      }
      i18n.global.locale.value = language;
    }
  );

  return {
    provide: {
      i18nGlobal: i18n.global,
    },
  };
});

export const localeLoaders = () => {
  const loaders: Record<string, () => Promise<any>> = {};
  const modules = import.meta.glob("~//locales/**.json");
  for (const path in modules) {
    const key = path.slice(9, -5);
    loaders[key] = modules[path] as () => Promise<any>;
  }
  return loaders;
};

export const messageCompiler: (
  message: string | any,
  {
    locale,
    key,
    onError,
  }: {
    locale: any;
    key: any;
    onError: any;
  }
) => (ctx: MessageContext) => unknown = (message, { locale, key, onError }) => {
  if (typeof message === "string") {
    /**
     * You can tune your message compiler performance more with your cache strategy or also memoization at here
     */
    const formatter = new IntlMessageFormat(message, locale);
    return (ctx: MessageContext) => {
      return formatter.format(ctx.values);
    };
  } else {
    /**
     * for AST.
     * If you would like to support it,
     * You need to transform locale messages such as `json`, `yaml`, etc. with the bundle plugin.
     */
    if (onError) {
      onError(new Error("not support for AST") as CompileError);
    }
    return () => key;
  }
};
