// Styles for docs/index.html. After changing class names in the page, rebuild with: npm run build:site
module.exports = Object.assign({
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"JetBrains Mono"', 'monospace'],
            display: ['"JetBrains Mono"', 'monospace'],
            mono: ['"JetBrains Mono"', 'monospace'],
          },
          colors: {
            // The stock palettes used in the page, retuned to the Hunch brand.
            emerald: { 300: '#A9E4FF', 400: '#8FDCFF', 500: '#5CC8FF', 600: '#0A84C1' },
            cyan: { 400: '#9BDCFF', 500: '#6FD3FF' },
            purple: { 300: '#CFD0FB', 400: '#BFC1FF', 500: '#8B86E0', 600: '#6560C4' },
            amber: { 300: '#F2D5A6', 400: '#EDBB62', 500: '#E0A43A' },
            slate: { 200: '#E2E8EF', 300: '#C3CCD6', 400: '#9AA5B1', 600: '#4A5561' },
            brand: {
              50: '#F0FDF4',
              100: '#DCFCE7',
              400: '#8FDCFF',
              500: '#5CC8FF',
              600: '#059669',
              emerald: '#5CC8FF',
              cyan: '#6FD3FF',
              purple: '#8B86E0',
              amber: '#F59E0B',
              rose: '#F43F5E',
              dark: '#0B0D10',
              darker: '#07090C',
              card: '#13161B',
              cardborder: 'rgba(255, 255, 255, 0.08)',
            }
          },
          animation: {
            'blob': 'blob 16s infinite cubic-bezier(0.4, 0, 0.2, 1)',
            'float': 'float 6s ease-in-out infinite',
            'float-fast': 'float 3.5s ease-in-out infinite',
            'pulse-glow': 'pulseGlow 3s ease-in-out infinite',
            'shimmer': 'shimmer 2.5s linear infinite',
            'radar': 'radar 4s linear infinite',
          },
          keyframes: {
            blob: {
              '0%, 100%': { transform: 'translateZ(0) translate(0px, 0px) scale(1)' },
              '33%': { transform: 'translateZ(0) translate(40px, -50px) scale(1.12)' },
              '66%': { transform: 'translateZ(0) translate(-30px, 30px) scale(0.92)' },
            },
            float: {
              '0%, 100%': { transform: 'translateY(0px)' },
              '50%': { transform: 'translateY(-12px)' },
            },
            pulseGlow: {
              '0%, 100%': { opacity: '0.8', transform: 'scale(1)' },
              '50%': { opacity: '0.4', transform: 'scale(0.97)' },
            },
            shimmer: {
              'from': { backgroundPosition: '0 0' },
              'to': { backgroundPosition: '-200% 0' },
            },
            radar: {
              '0%': { transform: 'rotate(0deg)' },
              '100%': { transform: 'rotate(360deg)' }
            }
          }
        }
      }
    }, { content: ['./docs/index.html'] });
