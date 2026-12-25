// ═══ Icônes en trait à la place des emojis (étape par étape) ═══════════════════════
// Dessins : icônes Tabler (licence MIT, Paweł Kuna) ; ballon plein : dessin maison (celui du 3x3).
// Le texte reste écrit avec ses emojis dans le code : ce fichier les remplace à l'affichage, dans les zones
// listées dans GM_IC_PORTEE (une zone de plus à chaque étape). L'emoji reste dans le texte (caché) : textContent,
// copier-coller et lecteurs d'écran ne changent pas. Jamais touchés : ce que les gens écrivent ([data-notr], messages,
// champs de saisie), les réactions aux messages (data-emo), les PDF et les notifications.
(function(){
var ICONES={
  'cake':'<path stroke="none" d="M0 0h24v24H0z" fill="none" /> <path d="M3 20h18v-8a3 3 0 0 0 -3 -3h-12a3 3 0 0 0 -3 3v8" /> <path d="M3 14.803c.312 .135 .654 .204 1 .197a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1c.35 .007 .692 -.062 1 -.197" /> <path d="M12 4l1.465 1.638a2 2 0 1 1 -3.015 .099l1.55 -1.737" />',
  'eye-off':'<path stroke="none" d="M0 0h24v24H0z" fill="none" /> <path d="M10.585 10.587a2 2 0 0 0 2.829 2.828" /> <path d="M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87" /> <path d="M3 3l18 18" />',
  'alarm':'<path d="M5 13a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/> <path d="M12 10l0 3l2 0"/> <path d="M7 4l-2.75 2"/> <path d="M17 4l2.75 2"/>',
  'alert-triangle':'<path d="M12 9v4"/> <path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0"/> <path d="M12 16h.01"/>',
  'archive':'<path d="M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2"/> <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-10"/> <path d="M10 12l4 0"/>',
  'baby-carriage':'<path d="M6 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M16 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M2 5h2.5l1.632 4.897a6 6 0 0 0 5.693 4.103h2.675a5.5 5.5 0 0 0 0 -11h-.5v6"/> <path d="M6 9h14"/> <path d="M9 17l1 -3"/> <path d="M16 14l1 3"/>',
  'ball-plein':'<circle cx="12" cy="12" r="9" style="fill:currentColor;fill-opacity:.35"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
  'ban':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/> <path d="M5.7 5.7l12.6 12.6"/>',
  'bell':'<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6"/> <path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  'bell-off':'<path d="M9.346 5.353c.21 -.129 .428 -.246 .654 -.353a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3m-1 3h-13a4 4 0 0 0 2 -3v-3a6.996 6.996 0 0 1 1.273 -3.707"/> <path d="M9 17v1a3 3 0 0 0 6 0v-1"/> <path d="M3 3l18 18"/>',
  'book':'<path d="M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0"/> <path d="M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0"/> <path d="M3 6l0 13"/> <path d="M12 6l0 13"/> <path d="M21 6l0 13"/>',
  'brush':'<path d="M3 21v-4a4 4 0 1 1 4 4h-4"/> <path d="M21 3a16 16 0 0 0 -12.8 10.2"/> <path d="M21 3a16 16 0 0 1 -10.2 12.8"/> <path d="M10.6 9a9 9 0 0 1 4.4 4.4"/>',
  'building-bank':'<path d="M3 21l18 0"/> <path d="M3 10l18 0"/> <path d="M5 6l7 -3l7 3"/> <path d="M4 10l0 11"/> <path d="M20 10l0 11"/> <path d="M8 14l0 3"/> <path d="M12 14l0 3"/> <path d="M16 14l0 3"/>',
  'bulb':'<path d="M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7"/> <path d="M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3"/> <path d="M9.7 17l4.6 0"/>',
  'burger':'<path d="M4 15h16a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4"/> <path d="M12 4c3.783 0 6.953 2.133 7.786 5h-15.572c.833 -2.867 4.003 -5 7.786 -5"/> <path d="M5 12h14"/>',
  'bus':'<path d="M4 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M16 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M4 17h-2v-11a1 1 0 0 1 1 -1h14a5 7 0 0 1 5 7v5h-2m-4 0h-8"/> <path d="M16 5l1.5 7l4.5 0"/> <path d="M2 10l15 0"/> <path d="M7 5l0 5"/> <path d="M12 5l0 5"/>',
  'calendar':'<path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12"/> <path d="M16 3v4"/> <path d="M8 3v4"/> <path d="M4 11h16"/>',
  'calendar-event':'<path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12"/> <path d="M16 3l0 4"/> <path d="M8 3l0 4"/> <path d="M4 11l16 0"/> <path d="M8 15h2v2h-2l0 -2"/>',
  'camera':'<path d="M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2"/> <path d="M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  'car':'<path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5"/>',
  'carre':'<rect x="5" y="5" width="14" height="14" rx="3" style="fill:currentColor"/>',
  'cash':'<path d="M7 15h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v3"/> <path d="M7 10a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -8"/> <path d="M12 14a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/>',
  'chart-bar':'<path d="M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -6"/> <path d="M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -10"/> <path d="M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -14"/> <path d="M4 20h14"/>',
  'chart-line':'<path d="M4 19l16 0"/> <path d="M4 15l4 -6l4 2l4 -5l4 4"/>',
  'check':'<path d="M5 12l5 5l10 -10"/>',
  'chevron-down':'<path d="M6 9l6 6l6 -6"/>',
  'circle-check':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/> <path d="M9 12l2 2l4 -4"/>',
  'circle-x':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/> <path d="M10 10l4 4m0 -4l-4 4"/>',
  'clipboard-list':'<path d="M9 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2h-2"/> <path d="M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2"/> <path d="M9 12l.01 0"/> <path d="M13 12l2 0"/> <path d="M9 16l.01 0"/> <path d="M13 16l2 0"/>',
  'clock':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/> <path d="M12 7v5l3 3"/>',
  'cloud':'<path d="M6.657 18c-2.572 0 -4.657 -2.007 -4.657 -4.483c0 -2.475 2.085 -4.482 4.657 -4.482c.393 -1.762 1.794 -3.2 3.675 -3.773c1.88 -.572 3.956 -.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 1.927 -1.551 3.487 -3.465 3.487h-11.878"/>',
  'coin-euro':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/> <path d="M14.401 8c-.669 -.628 -1.5 -1 -2.401 -1c-2.21 0 -4 2.239 -4 5s1.79 5 4 5c.9 0 1.731 -.372 2.4 -1"/> <path d="M7 10.5h4"/> <path d="M7 13.5h4"/>',
  'compass':'<path d="M8 16l2 -6l6 -2l-2 6l-6 2"/> <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/> <path d="M12 3l0 2"/> <path d="M12 19l0 2"/> <path d="M3 12l2 0"/> <path d="M19 12l2 0"/>',
  'confetti':'<path d="M4 5h2"/> <path d="M5 4v2"/> <path d="M11.5 4l-.5 2"/> <path d="M18 5h2"/> <path d="M19 4v2"/> <path d="M15 9l-1 1"/> <path d="M18 13l2 -.5"/> <path d="M18 19h2"/> <path d="M19 18v2"/> <path d="M14 16.518l-6.518 -6.518l-4.39 9.58a1 1 0 0 0 1.329 1.329l9.579 -4.39"/>',
  'credit-card':'<path d="M3 8a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3l0 -8"/> <path d="M3 10l18 0"/> <path d="M7 15l.01 0"/> <path d="M11 15l2 0"/>',
  'cup':'<path d="M5 11h14v-3h-14l0 3"/> <path d="M17.5 11l-1.5 10h-8l-1.5 -10"/> <path d="M6 8v-1a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v1"/> <path d="M15 5v-2"/>',
  'currency-euro':'<path d="M17.2 7a6 7 0 1 0 0 10"/> <path d="M13 10h-8m0 4h8"/>',
  'device-floppy':'<path d="M6 4h10l4 4v10a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2"/> <path d="M10 14a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M14 4l0 4l-6 0l0 -4"/>',
  'device-laptop':'<path d="M3 19l18 0"/> <path d="M5 7a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -8"/>',
  'device-mobile':'<path d="M6 5a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-14"/> <path d="M11 4h2"/> <path d="M12 17v.01"/>',
  'device-mobile-message':'<path d="M11 3h10v8h-3l-4 2v-2h-3l0 -8"/> <path d="M15 16v4a1 1 0 0 1 -1 1h-8a1 1 0 0 1 -1 -1v-14a1 1 0 0 1 1 -1h2"/> <path d="M10 18v.01"/>',
  'device-tv':'<path d="M3 9a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2l0 -9"/> <path d="M16 3l-4 4l-4 -4"/>',
  'dice-5':'<path d="M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14"/> <path d="M8 8.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor"/> <path d="M15 8.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor"/> <path d="M15 15.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor"/> <path d="M8 15.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor"/> <path d="M11.5 12a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor"/>',
  'door-exit':'<path d="M13 12v.01"/> <path d="M3 21h18"/> <path d="M5 21v-16a2 2 0 0 1 2 -2h7.5m2.5 10.5v7.5"/> <path d="M14 7h7m-3 -3l3 3l-3 3"/>',
  'download':'<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/> <path d="M7 11l5 5l5 -5"/> <path d="M12 4l0 12"/>',
  'eraser':'<path d="M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3"/> <path d="M18 13.3l-6.3 -6.3"/>',
  'file-text':'<path d="M14 3v4a1 1 0 0 0 1 1h4"/> <path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2"/> <path d="M9 9l1 0"/> <path d="M9 13l6 0"/> <path d="M9 17l6 0"/>',
  'files':'<path d="M15 3v4a1 1 0 0 0 1 1h4"/> <path d="M18 17h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h4l5 5v7a2 2 0 0 1 -2 2"/> <path d="M16 17v2a2 2 0 0 1 -2 2h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h2"/>',
  'first-aid-kit':'<path d="M8 8v-2a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v2"/> <path d="M4 10a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -8"/> <path d="M10 14h4"/> <path d="M12 12v4"/>',
  'flag':'<path d="M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0v-9"/> <path d="M5 21v-7"/>',
  'flag-3':'<path d="M5 14h14l-4.5 -4.5l4.5 -4.5h-14v16"/>',
  'flask':'<path d="M9 3l6 0"/> <path d="M10 9l4 0"/> <path d="M10 3v6l-4 11a.7 .7 0 0 0 .5 1h11a.7 .7 0 0 0 .5 -1l-4 -11v-6"/>',
  'flower':'<path d="M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/> <path d="M12 2a3 3 0 0 1 3 3c0 .562 -.259 1.442 -.776 2.64l-.724 1.36l1.76 -1.893c.499 -.6 .922 -1 1.27 -1.205a2.968 2.968 0 0 1 4.07 1.099a3.011 3.011 0 0 1 -1.09 4.098c-.374 .217 -.99 .396 -1.846 .535l-2.664 .366l2.4 .326c1 .145 1.698 .337 2.11 .576a3.011 3.011 0 0 1 1.09 4.098a2.968 2.968 0 0 1 -4.07 1.098c-.348 -.202 -.771 -.604 -1.27 -1.205l-1.76 -1.893l.724 1.36c.516 1.199 .776 2.079 .776 2.64a3 3 0 0 1 -6 0c0 -.562 .259 -1.442 .776 -2.64l.724 -1.36l-1.76 1.893c-.499 .601 -.922 1 -1.27 1.205a2.968 2.968 0 0 1 -4.07 -1.098a3.011 3.011 0 0 1 1.09 -4.098c.374 -.218 .99 -.396 1.846 -.536l2.664 -.366l-2.4 -.325c-1 -.145 -1.698 -.337 -2.11 -.576a3.011 3.011 0 0 1 -1.09 -4.099a2.968 2.968 0 0 1 4.07 -1.099c.348 .203 .771 .604 1.27 1.205l1.76 1.894c-1 -2.292 -1.5 -3.625 -1.5 -4a3 3 0 0 1 3 -3"/>',
  'folder':'<path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2"/>',
  'folder-open':'<path d="M5 19l2.757 -7.351a1 1 0 0 1 .936 -.649h12.307a1 1 0 0 1 .986 1.164l-.996 5.211a2 2 0 0 1 -1.964 1.625h-14.026a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2"/>',
  'folders':'<path d="M9 3h3l2 2h5a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2"/> <path d="M17 16v2a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2h2"/>',
  'friends':'<path d="M5 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M5 22v-5l-1 -1v-4a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4l-1 1v5"/> <path d="M15 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M15 22v-4h-2l2 -6a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1l2 6h-2v4"/>',
  'gift':'<path d="M3 9a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1l0 -2"/> <path d="M12 8l0 13"/> <path d="M19 12v7a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-7"/> <path d="M7.5 8a2.5 2.5 0 0 1 0 -5a4.8 8 0 0 1 4.5 5a4.8 8 0 0 1 4.5 -5a2.5 2.5 0 0 1 0 5"/>',
  'hand-finger':'<path d="M8 13v-8.5a1.5 1.5 0 0 1 3 0v7.5"/> <path d="M11 11.5v-2a1.5 1.5 0 1 1 3 0v2.5"/> <path d="M14 10.5a1.5 1.5 0 0 1 3 0v1.5"/> <path d="M17 11.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47"/>',
  'hand-stop':'<path d="M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5"/> <path d="M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5"/> <path d="M14 5.5a1.5 1.5 0 0 1 3 0v6.5"/> <path d="M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47"/>',
  'heart':'<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/>',
  'heart-handshake':'<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/> <path d="M12 6l-3.293 3.293a1 1 0 0 0 0 1.414l.543 .543c.69 .69 1.81 .69 2.5 0l1 -1a3.182 3.182 0 0 1 4.5 0l2.25 2.25"/> <path d="M12.5 15.5l2 2"/> <path d="M15 13l2 2"/>',
  'home':'<path d="M5 12l-2 0l9 -9l9 9l-2 0"/> <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7"/> <path d="M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6"/>',
  'hourglass':'<path d="M6.5 7h11"/> <path d="M6.5 17h11"/> <path d="M6 20v-2a6 6 0 1 1 12 0v2a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1"/> <path d="M6 4v2a6 6 0 1 0 12 0v-2a1 1 0 0 0 -1 -1h-10a1 1 0 0 0 -1 1"/>',
  'id':'<path d="M3 7a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v10a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3l0 -10"/> <path d="M7 10a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M15 8l2 0"/> <path d="M15 12l2 0"/> <path d="M7 16l10 0"/>',
  'inbox':'<path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12"/> <path d="M4 13h3l3 3h4l3 -3h3"/>',
  'key':'<path d="M16.555 3.843l3.602 3.602a2.877 2.877 0 0 1 0 4.069l-2.643 2.643a2.877 2.877 0 0 1 -4.069 0l-.301 -.301l-6.558 6.558a2 2 0 0 1 -1.239 .578l-.175 .008h-1.172a1 1 0 0 1 -.993 -.883l-.007 -.117v-1.172a2 2 0 0 1 .467 -1.284l.119 -.13l.414 -.414h2v-2h2v-2l2.144 -2.144l-.301 -.301a2.877 2.877 0 0 1 0 -4.069l2.643 -2.643a2.877 2.877 0 0 1 4.069 0"/> <path d="M15 9h.01"/>',
  'leaf':'<path d="M5 21c.5 -4.5 2.5 -8 7 -10"/> <path d="M9 18c6.218 0 10.5 -3.288 11 -12v-2h-4.014c-9 0 -11.986 4 -12 9c0 1 0 3 2 5h3l.014 0"/>',
  'link':'<path d="M9 15l6 -6"/> <path d="M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464"/> <path d="M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463"/>',
  'lock':'<path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6"/> <path d="M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0"/> <path d="M8 11v-4a4 4 0 1 1 8 0v4"/>',
  'lock-open':'<path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2l0 -6"/> <path d="M11 16a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/> <path d="M8 11v-5a4 4 0 0 1 8 0"/>',
  'lock-password':'<path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2l0 -6"/> <path d="M8 11v-4a4 4 0 1 1 8 0v4"/> <path d="M15 16h.01"/> <path d="M12.01 16h.01"/> <path d="M9.02 16h.01"/>',
  'mail':'<path d="M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10"/> <path d="M3 7l9 6l9 -6"/>',
  'map-pin':'<path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/> <path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0"/>',
  'medal':'<path d="M12 4v3m-4 -3v6m8 -6v6"/> <path d="M12 18.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5l-3 -1.5"/>',
  'medal-2':'<path d="M9 3h6l3 7l-6 2l-6 -2l3 -7"/> <path d="M12 12l-3 -9"/> <path d="M15 11l-3 -8"/> <path d="M12 19.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5l-3 -1.5"/>',
  'message-circle':'<path d="M3 20l1.3 -3.9c-2.324 -3.437 -1.426 -7.872 2.1 -10.374c3.526 -2.501 8.59 -2.296 11.845 .48c3.255 2.777 3.695 7.266 1.029 10.501c-2.666 3.235 -7.615 4.215 -11.574 2.293l-4.7 1"/>',
  'microphone':'<path d="M9 5a3 3 0 0 1 3 -3a3 3 0 0 1 3 3v5a3 3 0 0 1 -3 3a3 3 0 0 1 -3 -3l0 -5"/> <path d="M5 10a7 7 0 0 0 14 0"/> <path d="M8 21l8 0"/> <path d="M12 17l0 4"/>',
  'mood-kid':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/> <path d="M9 10l.01 0"/> <path d="M15 10l.01 0"/> <path d="M9.5 15a3.5 3.5 0 0 0 5 0"/> <path d="M12 3a2 2 0 0 0 0 4"/>',
  'package':'<path d="M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5"/> <path d="M12 12l8 -4.5"/> <path d="M12 12l0 9"/> <path d="M12 12l-8 -4.5"/> <path d="M16 5.25l-8 4.5"/>',
  'palette':'<path d="M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25"/> <path d="M7.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/> <path d="M11.5 7.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/> <path d="M15.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  'paperclip':'<path d="M15 7l-6.5 6.5a1.5 1.5 0 0 0 3 3l6.5 -6.5a3 3 0 0 0 -6 -6l-6.5 6.5a4.5 4.5 0 0 0 9 9l6.5 -6.5"/>',
  'pencil':'<path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4"/> <path d="M13.5 6.5l4 4"/>',
  'phone':'<path d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2"/>',
  'photo':'<path d="M15 8h.01"/> <path d="M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12"/> <path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5"/> <path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3"/>',
  'pin':'<path d="M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4"/> <path d="M9 15l-4.5 4.5"/> <path d="M14.5 4l5.5 5.5"/>',
  'pizza':'<path d="M12 21.5c-3.04 0 -5.952 -.714 -8.5 -1.983l8.5 -16.517l8.5 16.517a19.09 19.09 0 0 1 -8.5 1.983"/> <path d="M5.38 15.866a14.94 14.94 0 0 0 6.815 1.634a14.944 14.944 0 0 0 6.502 -1.479"/> <path d="M13 11.01v-.01"/> <path d="M11 14v-.01"/>',
  'player-pause':'<path d="M6 6a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -12"/> <path d="M14 6a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -12"/>',
  'plus':'<path d="M12 5l0 14"/> <path d="M5 12l14 0"/>',
  'printer':'<path d="M17 17h2a2 2 0 0 0 2 -2v-4a2 2 0 0 0 -2 -2h-14a2 2 0 0 0 -2 2v4a2 2 0 0 0 2 2h2"/> <path d="M17 9v-4a2 2 0 0 0 -2 -2h-6a2 2 0 0 0 -2 2v4"/> <path d="M7 15a2 2 0 0 1 2 -2h6a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-6a2 2 0 0 1 -2 -2l0 -4"/>',
  'receipt':'<path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2m4 -14h6m-6 4h6m-2 4h2"/>',
  'refresh':'<path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4"/> <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/>',
  'repeat':'<path d="M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3"/> <path d="M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3"/>',
  'rocket':'<path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3 -5a9 9 0 0 0 6 -8a3 3 0 0 0 -3 -3a9 9 0 0 0 -8 6a6 6 0 0 0 -5 3"/> <path d="M7 14a6 6 0 0 0 -3 6a6 6 0 0 0 6 -3"/> <path d="M14 9a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  'rond':'<circle cx="12" cy="12" r="7" style="fill:currentColor"/>',
  'rosette-discount-check':'<path d="M5 7.2a2.2 2.2 0 0 1 2.2 -2.2h1a2.2 2.2 0 0 0 1.55 -.64l.7 -.7a2.2 2.2 0 0 1 3.12 0l.7 .7c.412 .41 .97 .64 1.55 .64h1a2.2 2.2 0 0 1 2.2 2.2v1c0 .58 .23 1.138 .64 1.55l.7 .7a2.2 2.2 0 0 1 0 3.12l-.7 .7a2.2 2.2 0 0 0 -.64 1.55v1a2.2 2.2 0 0 1 -2.2 2.2h-1a2.2 2.2 0 0 0 -1.55 .64l-.7 .7a2.2 2.2 0 0 1 -3.12 0l-.7 -.7a2.2 2.2 0 0 0 -1.55 -.64h-1a2.2 2.2 0 0 1 -2.2 -2.2v-1a2.2 2.2 0 0 0 -.64 -1.55l-.7 -.7a2.2 2.2 0 0 1 0 -3.12l.7 -.7a2.2 2.2 0 0 0 .64 -1.55v-1"/> <path d="M9 12l2 2l4 -4"/>',
  'run':'<path d="M11.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M4 17l5 1l.75 -1.5"/> <path d="M15 21v-4l-4 -3l1 -6"/> <path d="M7 12v-3l5 -1l3 3l3 1"/>',
  'school':'<path d="M22 9l-10 -4l-10 4l10 4l10 -4v6"/> <path d="M6 10.6v5.4a6 3 0 0 0 12 0v-5.4"/>',
  'search':'<path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/> <path d="M21 21l-6 -6"/>',
  'send':'<path d="M10 14l11 -11"/> <path d="M21 3l-6.5 18a.55 .55 0 0 1 -1 0l-3.5 -7l-7 -3.5a.55 .55 0 0 1 0 -1l18 -6.5"/>',
  'settings':'<path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065"/> <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  'shield':'<path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3"/>',
  'shirt':'<path d="M15 4l6 2v5h-3v8a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-8h-3v-5l6 -2a3 3 0 0 0 6 0"/>',
  'shirt-sport':'<path d="M15 4l6 2v5h-3v8a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-8h-3v-5l6 -2a3 3 0 0 0 6 0"/> <path d="M10.5 11h2.5l-1.5 5"/>',
  'shopping-cart':'<path d="M4 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M15 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M17 17h-11v-14h-2"/> <path d="M6 5l14 1l-1 7h-13"/>',
  'sparkles':'<path d="M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6"/>',
  'speakerphone':'<path d="M18 8a3 3 0 0 1 0 6"/> <path d="M10 8v11a1 1 0 0 1 -1 1h-1a1 1 0 0 1 -1 -1v-5"/> <path d="M12 8l4.524 -3.77a.9 .9 0 0 1 1.476 .692v12.156a.9 .9 0 0 1 -1.476 .692l-4.524 -3.77h-8a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h8"/>',
  'star':'<path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245"/>',
  'stopwatch':'<path d="M5 13a7 7 0 1 0 14 0a7 7 0 0 0 -14 0"/> <path d="M14.5 10.5l-2.5 2.5"/> <path d="M17 8l1 -1"/> <path d="M14 3h-4"/>',
  'sun':'<path d="M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/> <path d="M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7"/>',
  'target':'<path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/> <path d="M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0"/> <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/>',
  'tent':'<path d="M11 14l4 6h6l-9 -16l-9 16h6l4 -6"/>',
  'thumb-down':'<path d="M7 13v-8a1 1 0 0 0 -1 -1h-2a1 1 0 0 0 -1 1v7a1 1 0 0 0 1 1h3a4 4 0 0 1 4 4v1a2 2 0 0 0 4 0v-5h3a2 2 0 0 0 2 -2l-1 -5a2 3 0 0 0 -2 -2h-7a3 3 0 0 0 -3 3"/>',
  'thumb-up':'<path d="M7 11v8a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1h3a4 4 0 0 0 4 -4v-1a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1 -2 2h-7a3 3 0 0 1 -3 -3"/>',
  'ticket':'<path d="M15 5l0 2"/> <path d="M15 11l0 2"/> <path d="M15 17l0 2"/> <path d="M5 5h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-3a2 2 0 0 0 0 -4v-3a2 2 0 0 1 2 -2"/>',
  'tools-kitchen-2':'<path d="M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12m0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3"/>',
  'trash':'<path d="M4 7l16 0"/> <path d="M10 11l0 6"/> <path d="M14 11l0 6"/> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/>',
  'trophy':'<path d="M8 21l8 0"/> <path d="M12 17l0 4"/> <path d="M7 4l10 0"/> <path d="M17 4v8a5 5 0 0 1 -10 0v-8"/> <path d="M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/> <path d="M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>',
  'user':'<path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/> <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/>',
  'users-group':'<path d="M10 13a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M8 21v-1a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v1"/><path d="M15 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M17 10h2a2 2 0 0 1 2 2v1"/><path d="M5 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M3 13v-1a2 2 0 0 1 2 -2h2"/>',
  'users':'<path d="M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/> <path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/> <path d="M16 3.13a4 4 0 0 1 0 7.75"/> <path d="M21 21v-2a4 4 0 0 0 -3 -3.85"/>',
  'world':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/> <path d="M3.6 9h16.8"/> <path d="M3.6 15h16.8"/> <path d="M11.5 3a17 17 0 0 0 0 18"/> <path d="M12.5 3a17 17 0 0 1 0 18"/>',
  'x':'<path d="M18 6l-12 12"/> <path d="M6 6l12 12"/>'
};
var EMOJI={"🎂": ["cake"], "🙈": ["eye-off"], "✕": ["x"], "✓": ["check"], "🔒": ["lock"], "📄": ["file-text"], "🏀": ["ball-plein"], "📷": ["camera"], "🔔": ["bell"], "⚠": ["alert-triangle", "#d97706"], "📍": ["map-pin"], "👍": ["thumb-up"], "⚙": ["settings"], "📋": ["clipboard-list"], "👎": ["thumb-down"], "📣": ["speakerphone"], "📊": ["chart-bar"], "📅": ["calendar-event"], "⏸": ["player-pause"], "🏆": ["trophy"], "✅": ["circle-check", "var(--grn,#2e7d32)"], "📎": ["paperclip"], "✖": ["x"], "🎉": ["confetti"], "💬": ["message-circle"], "🧾": ["receipt"], "★": ["star"], "🖼": ["photo"], "⭐": ["star"], "🥤": ["cup"], "🎁": ["gift"], "🤝": ["heart-handshake"], "💶": ["currency-euro"], "👥": ["users"], "🔕": ["bell-off"], "🚗": ["car"], "⏳": ["hourglass"], "🙋": ["hand-stop"], "👕": ["shirt"], "🎲": ["dice-5"], "📲": ["device-mobile-message"], "🎟": ["ticket"], "🎫": ["ticket"], "📝": ["pencil"], "💡": ["bulb"], "📌": ["pin"], "☀": ["sun"], "💳": ["credit-card"], "📺": ["device-tv"], "📘": ["book"], "📥": ["inbox"], "🔑": ["key"], "⬇": ["download"], "🗑": ["trash"], "⛔": ["ban", "var(--red,#c0392b)"], "⏱": ["stopwatch"], "✏": ["pencil"], "☁": ["cloud"], "⏰": ["alarm"], "🔐": ["lock-password"], "✗": ["x"], "👨": ["user"], "👩": ["user"], "👧": ["user"], "🏦": ["building-bank"], "📈": ["chart-line"], "📕": ["book"], "📗": ["book"], "🧪": ["flask"], "📁": ["folder"], "✎": ["pencil"], "📂": ["folder-open"], "✋": ["hand-stop"], "🚪": ["door-exit"], "🚻": ["friends"], "⛑": ["first-aid-kit"], "🛡": ["shield"], "💰": ["coin-euro"], "🗂": ["folders"], "🧭": ["compass"], "🏠": ["home"], "🏃": ["run"], "👋": ["hand-finger"], "➤": ["send"], "💵": ["cash"], "📑": ["files"], "🌐": ["world"], "💚": ["heart", "#2e9e5b"], "👤": ["user"], "🎨": ["palette"], "➕": ["plus"], "💾": ["device-floppy"], "❤": ["heart", "#d6336c"], "❌": ["circle-x", "var(--red,#c0392b)"], "💯": ["rosette-discount-check"], "🎤": ["microphone"], "🔗": ["link"], "🕓": ["clock"], "🗄": ["archive"], "🪪": ["id"], "✉": ["mail"], "🖍": ["brush"], "🧽": ["eraser"], "⌄": ["chevron-down"], "🍁": ["leaf"], "🍂": ["leaf"], "🎯": ["target"], "🫷": ["hand-stop"], "💻": ["device-laptop"], "🚫": ["ban", "var(--red,#c0392b)"], "🟣": ["rond", "#8e44ad"], "🟡": ["rond", "#f1c40f"], "⬜": ["carre", "#b4b2a9"], "🟪": ["carre", "#8e44ad"], "🟠": ["rond", "#e8670a"], "🌸": ["flower"], "🟧": ["carre", "#e8670a"], "📦": ["package"], "📞": ["phone"], "📱": ["device-mobile"], "🔁": ["repeat"], "🗓": ["calendar"], "📢": ["speakerphone"], "🥇": ["medal"], "🏅": ["medal-2"], "🚩": ["flag"], "🏁": ["flag-3"], "🌟": ["sparkles"], "👦": ["user"], "🚌": ["bus"], "🚐": ["bus"], "📸": ["camera"], "🎽": ["shirt-sport"], "🍔": ["burger"], "🍕": ["pizza"], "🍽": ["tools-kitchen-2"], "👶": ["baby-carriage"], "🧒": ["mood-kid"], "🔓": ["lock-open"], "🚀": ["rocket"], "🖨": ["printer"], "🔎": ["search"], "🔍": ["search"], "🏕": ["tent"], "🎓": ["school"], "🧑": ["user"], "🔄": ["refresh"], "🛒": ["shopping-cart"], "☆": ["star"]};
// Écrans (id des .scr) et zones où la conversion est active. Étape 1 : accueil, admin, paramètres, menu du bas.
window.GM_IC_TOUT=true;   // étape 4 : tous les écrans (la liste ci-dessous reste pour mémoire)
window.GM_IC_PORTEE=window.GM_IC_PORTEE||["scr-portal","scr-admin","scr-parametres","bnav-main",
  // étape 2 : Communauté, messagerie, événements, licences
  "scr-communaute","scr-channel-detail","scr-chat","scr-admin-comm","scr-annuaire","scr-evt","scr-calendrier","scr-parent-events","scr-pole-evenement","scr-pole-entrainement","scr-licences","scr-licence-detail","scr-inscriptions","scr-inscription",
  // étape 3 : compta, inventaire et buvette, sponsors, tournoi, documents
  "scr-comptabilite","scr-inventaire","scr-sponsors","scr-documents","scr-trn","scr-trnequipe","scr-marque","scr-matchday","scr-plateau"];
var CLES=Object.keys(EMOJI).sort(function(a,b){ return b.length-a.length; });
var FAMILLE="👨👩👧👦🧑";
function motif(){
  var k=CLES.join("|");
  return new RegExp("(?:"+k+")\\uFE0F?[\\u{1F3FB}-\\u{1F3FF}]?(?:\\u200D(?:"+k+")\\uFE0F?)*","gu");
}
// Découpe un texte en morceaux : {t:"texte"} ou {e:"🔒", i:"lock", c:"couleur"}. null si aucun emoji connu.
window.gmIcSegments=function(s){
  s=String(s==null?"":s); var re=motif(), out=[], dernier=0, m, trouve=false;
  while((m=re.exec(s))){
    trouve=true;
    if(m.index>dernier) out.push({t:s.slice(dernier,m.index)});
    var e=m[0], prem=Array.from(e)[0], def=EMOJI[prem]||EMOJI[prem+"\uFE0F"], nom=def[0];
    if(e.indexOf("\u200D")>0&&FAMILLE.indexOf(prem)>=0) nom="users-group";
    out.push({e:e,i:nom,c:def[1]||""});
    dernier=m.index+e.length;
  }
  if(!trouve) return null;
  if(dernier<s.length) out.push({t:s.slice(dernier)});
  return out;
};
window.gmIcSvg=function(nom,couleur){
  var corps=ICONES[nom]; if(!corps) return "";
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'+(couleur?' style="color:'+couleur+'"':'')+'>'+corps+'</svg>';
};
var EXCLU='[data-notr],[data-noic],.ta-cloud,#modal-weather,[data-meteo],.notr,.msg-bubble,.msg-pseudo,[data-emo],textarea,input,select,option,script,style,code,pre,[contenteditable="true"],svg,.gm-ic';
function exclu(el){ return !el||!el.closest||!!el.closest(EXCLU); }
function dansPortee(el){
  if(!el||!el.closest) return false;
  if(window.GM_IC_PAGE||window.GM_IC_TOUT) return true;   // pages publiques (tournoi, buvette, bénévole) et, depuis l'étape 4, toute l'appli
  var z=el.closest(".scr,nav.bnav");
  if(!z){ var on=document.querySelector(".scr.on"); return !!on&&window.GM_IC_PORTEE.indexOf(on.id)>=0; }   // fenêtre, feuille ou bandeau posés sur l'écran affiché
  return window.GM_IC_PORTEE.indexOf(z.id)>=0;
}
function pastille(s){
  var sp=document.createElement("span"); sp.className="gm-ic"; sp.setAttribute("data-e",s.e);
  sp.innerHTML=window.gmIcSvg(s.i,s.c);
  var t=document.createElement("span"); t.className="gm-ic-t"; t.textContent=s.e; sp.appendChild(t);
  return sp;
}
function remplacer(n){
  var v=n.nodeValue; if(!v||v.length>2000) return;
  var segs=window.gmIcSegments(v); if(!segs||!n.parentNode) return;
  var f=document.createDocumentFragment();
  segs.forEach(function(s){ if(s.e) f.appendChild(pastille(s)); else if(s.t) f.appendChild(document.createTextNode(s.t)); });
  n.parentNode.replaceChild(f,n);
}
function convertir(racine){
  if(!racine) return;
  if(racine.nodeType===3){ if(racine.parentElement&&!exclu(racine.parentElement)&&dansPortee(racine.parentElement)) remplacer(racine); return; }
  if(racine.nodeType!==1||exclu(racine)) return;
  var ok=dansPortee(racine), w=document.createTreeWalker(racine,4,null), n, liste=[];
  while((n=w.nextNode())){ if(n.nodeValue&&n.nodeValue.length<=2000) liste.push(n); }
  liste.forEach(function(t){ var p=t.parentElement; if(p&&!exclu(p)&&(ok||dansPortee(p))) remplacer(t); });
}
// Rend les emojis d'origine (avant que la traduction ou le vocabulaire du club ne relisent les textes).
window.gmIcAnnuler=function(){
  var l=document.querySelectorAll(".gm-ic");
  for(var i=0;i<l.length;i++){ var s=l[i]; if(s.parentNode) s.parentNode.replaceChild(document.createTextNode(s.getAttribute("data-e")||""),s); }
  if(l.length&&document.body) document.body.normalize();
};
window.gmIcConvertir=function(r){ convertir(r||document.body); };
var file=[], prevu=false;
function planifier(n){ file.push(n); if(prevu) return; prevu=true; (window.requestAnimationFrame||setTimeout)(function(){ prevu=false; var l=file; file=[]; l.forEach(function(x){ if(x.isConnected!==false) convertir(x); }); }); }
function demarrer(){
  if(!document.getElementById("gm-ic-css")){   // pages publiques sans css/style.css
    var st=document.createElement("style"); st.id="gm-ic-css";
    st.textContent=".gm-ic{display:inline-block;position:relative;width:1.15em;height:1.15em;vertical-align:-.2em;line-height:1}.gm-ic svg{display:block;width:100%;height:100%}.gm-ic-t{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}";
    document.head.appendChild(st);
  }
  var obs=new MutationObserver(function(muts){
    for(var i=0;i<muts.length;i++){
      var m=muts[i];
      if(m.type==="characterData") planifier(m.target);
      else for(var j=0;j<m.addedNodes.length;j++) planifier(m.addedNodes[j]);
    }
  });
  obs.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
  planifier(document.body);
}
if(typeof document!=="undefined"){
  if(document.body) demarrer(); else document.addEventListener("DOMContentLoaded",demarrer);
}
})();
