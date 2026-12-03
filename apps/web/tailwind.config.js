/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        tapshoe: '#171819',
        surface: '#202224',
        borderline: '#2E3134',
        sage: {
          DEFAULT: '#8B956E',
          bright: '#A3B18A'
        },
        firecracker: '#FF6B42',
        pumpkin: '#D64218',
        ivory: '#F2EFE9'
      },
      fontFamily: {
        display: ['"Not Beast"', '"Anton"', 'Impact', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      }
    }
  },
  plugins: []
};
