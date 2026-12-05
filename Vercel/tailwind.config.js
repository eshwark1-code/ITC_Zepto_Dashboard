/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#5c39d7",
          dark: "#4528b4",
          soft: "#f0edff",
        },
      },
    },
  },
  plugins: [],
};
