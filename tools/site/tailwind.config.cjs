// Styles for docs/index.html. After changing class names in the page, rebuild with: npm run build:site
module.exports = Object.assign({
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['Inter', 'sans-serif'],
            display: ['"Plus Jakarta Sans"', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
          },
          colors: {
            brand: {
              50: '#F0FDF4',
              100: '#DCFCE7',
              400: '#34D399',
              500: '#10B981',
              600: '#059669',
              emerald: '#10B981',
              cyan: '#06B6D4',
              purple: '#8B5CF6',
              amber: '#F59E0B',
              rose: '#F43F5E',
              dark: '#07090E',
              darker: '#040508',
              card: '#0D1117',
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
