import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'desola-yellow': '#FFD600',
        'desola-gold': '#F7D117',
        'desola-black': '#0D0D0D',
        'desola-cream': '#FFFDF2',
      },
      fontFamily: {
        sans: ['var(--font-space-grotesk)', 'sans-serif'],
        display: ['var(--font-archivo-black)', 'sans-serif'],
        anton: ['var(--font-anton)', 'sans-serif'],
      },
      boxShadow: {
        'brutal-sm': '3px 3px 0px #0D0D0D',
        brutal: '5px 5px 0px #0D0D0D',
        'brutal-lg': '8px 8px 0px #0D0D0D',
      },
    },
  },
  plugins: [],
};

export default config;
