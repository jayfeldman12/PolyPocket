module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Drizzle migrations are .sql files; inline them as strings at build time.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
