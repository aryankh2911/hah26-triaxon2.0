// Fontsource packages ship CSS only.
declare module "@fontsource/*";
declare module "*?worker&url" { const url: string; export default url; }
