// Objetivos táctiles de 44 px en móvil y tablet (estándares del proyecto); 36–40 px en escritorio.
const TOUCH = 'max-lg:min-h-11'

export default defineAppConfig({
  ui: {
    colors: {
      // El primario se fija a negro tinta en main.css; la paleta stone da sus tonos claros.
      primary: 'stone',
      neutral: 'stone',
    },
    button: {
      slots: { base: `rounded-lg font-semibold ${TOUCH}` },
      defaultVariants: { size: 'lg' },
    },
    input: {
      slots: { base: `rounded-lg ${TOUCH}` },
      defaultVariants: { size: 'lg' },
    },
    select: {
      slots: { base: `rounded-lg ${TOUCH}` },
      defaultVariants: { size: 'lg' },
    },
    textarea: {
      defaultVariants: { size: 'lg' },
    },
    modal: {
      slots: {
        title: 'font-heading text-lg font-semibold text-highlighted',
      },
    },
    card: {
      slots: {
        root: 'rounded-xl shadow-xs dark:shadow-none',
      },
    },
  },
})
