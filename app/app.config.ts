export default defineAppConfig({
  ui: {
    colors: {
      // El primario se fija a negro tinta en main.css; la paleta stone da sus tonos claros.
      primary: 'stone',
      neutral: 'stone',
    },
    button: {
      slots: { base: 'font-semibold' },
    },
    modal: {
      slots: {
        title: 'font-heading text-lg font-semibold text-highlighted',
      },
    },
  },
})
