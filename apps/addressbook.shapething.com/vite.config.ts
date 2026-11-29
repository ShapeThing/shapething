import { typedSparql } from "@shapething/typed-sparql";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// typedSparql generates a .rq.d.ts next to every .rq file in src, so importing a query gives its
// typed rows (see src/contacts.ts).
export default defineConfig({
  plugins: [typedSparql(), react()],
  build: {
    sourcemap: true,
  },
  // The renderer loads FullCalendar only when the birthdays calendar first shows. Found that late,
  // Vite would optimize it then and reload the page - so it is optimized up front.
  optimizeDeps: {
    include: [
      "@shapething/shacl-renderer > @fullcalendar/react",
      "@shapething/shacl-renderer > @fullcalendar/react/daygrid",
      "@shapething/shacl-renderer > @fullcalendar/react/timegrid",
      "@shapething/shacl-renderer > @fullcalendar/react/list",
      "@shapething/shacl-renderer > @fullcalendar/react/locales-all",
      "@shapething/shacl-renderer > @fullcalendar/react/themes/classic",
    ],
  },
});
