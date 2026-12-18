/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        ranah: {
          ivory: '#F8F7F2',
          white: '#FFFFFF',
          sage: '#E7EDE5',
          mutedGreen: '#79947B',
          forest: '#354F3D',
          mutedBlue: '#71899B',
          sand: '#D8B98A',
          warmGray: '#E9E3D8',
          coral: '#B96D61',
          ink: '#223026',
          inkSoft: '#4E5E53',
        },
      },
    },
  },
  plugins: [],
}
