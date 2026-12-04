// Objetivos táctiles de 44 px en móvil y tablet (estándares del proyecto); 36–40 px en escritorio.
const TOUCH = 'max-lg:min-h-11'

export default defineAppConfig({
  ui: {
    colors: {
      // El primario se fija a negro tinta en main.css; la paleta stone da sus tonos claros.
      primary: 'stone',
      neutral: 'stone',
      success: 'emerald',
      warning: 'amber',
      error: 'red',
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
    // Escritorio: diálogo centrado de 16 px de radio. Móvil: hoja a pantalla completa con cabecera
    // y pie fijos (el cuerpo es lo único que se desplaza).
    modal: {
      slots: {
        content: 'sm:rounded-2xl sm:shadow-[0_8px_24px_rgb(28_25_23/0.12)]',
        header: 'pe-14',
        title: 'font-heading text-lg font-semibold text-highlighted',
        footer: 'bg-default max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))]',
      },
      compoundVariants: [
        {
          scrollable: false,
          fullscreen: false,
          class: {
            content:
              'sm:max-w-xl max-sm:inset-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:ring-0',
          },
        },
      ],
    },
    card: {
      slots: {
        root: 'rounded-xl shadow-xs dark:shadow-none',
      },
    },
  },
})
