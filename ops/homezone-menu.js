// homezone-menu.js: adds "Daily Planner" to Mealie's side menu, directly under "Meal Planner", and
// rebrands Mealie's screens as HomeZone (Paul 22 Dec: "remove all reference to mealie"):
//  - "Mealie" -> "HomeZone" in on-screen text, tab title, placeholders and tooltips
//  - links to Mealie's project (GitHub, Docs, Sponsor) hidden
//  - the knife-and-fork logo -> the house, in the sign-in logo circle and top bar only
// Display only: nothing typed into a form, and nothing sent to the server, is changed.
// nginx injects this into Mealie's pages (ops/nginx-planner.conf). Mealie is a Vue app that redraws its
// menu at will, so we watch for redraws and re-add the item. If Mealie ever changes its menu so the
// Meal Planner link is not found, this does nothing at all (it never breaks Mealie's own page);
// tests/menu_link_check.mjs catches that after a Mealie upgrade.
(function () {
  'use strict'
  var MEAL = 'a[href="/household/mealplan/planner/view"]'
  // Material Design "calendar-clock" icon, the same icon set Mealie uses.
  var ICON = 'M15,13H16.5V15.82L18.94,17.23L18.19,18.53L15,16.69V13M19,8H5V19H9.67C9.24,18.09 9,17.07 9,16A7,7 0 0,1 16,9C17.07,9 18.09,9.24 19,9.67V8M5,21C3.89,21 3,20.1 3,19V5C3,3.89 3.89,3 5,3H6V1H8V3H16V1H18V3H19A2,2 0 0,1 21,5V11.1C22.24,12.36 23,14.09 23,16A7,7 0 0,1 16,23C14.09,23 12.36,22.24 11.1,21H5M16,11.15A4.85,4.85 0 0,0 11.15,16C11.15,18.68 13.32,20.85 16,20.85A4.85,4.85 0 0,0 20.85,16C20.85,13.32 18.68,11.15 16,11.15Z'
  // Mealie's knife-and-fork logo path, and Material Design "home" (HomeZone's house).
  var MEALIE_LOGO = 'M8.1,13.34L3.91,9.16C2.35,7.59 2.35,5.06 3.91,3.5L10.93,10.5L8.1,13.34M13.41,13L20.29,19.88L18.88,21.29L12,14.41L5.12,21.29L3.71,19.88L13.36,10.22L13.16,10C12.38,9.23 12.38,7.97 13.16,7.19L17.5,2.82L18.43,3.74L15.19,7L16.15,7.94L19.39,4.69L20.31,5.61L17.06,8.85L18,9.81L21.26,6.56L22.18,7.5L17.81,11.84C17.03,12.62 15.77,12.62 15,11.84L14.78,11.64L13.41,13Z'
  var HOUSE = 'M10,20V14H14V20H19V12H22L12,2L2,12H5V20H10Z'
  function brand() {
    // The same path is also Mealie's general "recipe" icon (recipe cards, Cook Mode, lists): swap it ONLY
    // in the sign-in page's logo circle and the top bar, never anywhere else.
    var paths = document.querySelectorAll('.v-card .icon-avatar svg path, header svg path, .v-app-bar svg path')
    for (var i = 0; i < paths.length; i++) if (paths[i].getAttribute('d') === MEALIE_LOGO) paths[i].setAttribute('d', HOUSE)
    // On-screen text. Capitalised word only: lowercase technical names (mealie.db, mealie.zip) are real
    // file names an admin may need, so they stay. Form fields hold values, not text nodes: untouched.
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var el = n.parentNode
        if (!el || el.closest('script,style,textarea,[contenteditable="true"]')) return NodeFilter.FILTER_REJECT
        return NAME.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      }
    }), n, hits = []
    while ((n = w.nextNode())) hits.push(n)
    for (var k = 0; k < hits.length; k++) hits[k].nodeValue = hits[k].nodeValue.replace(NAMES, 'HomeZone')
    var attrs = document.querySelectorAll('[placeholder*="Mealie"],[title*="Mealie"],[aria-label*="Mealie"],[alt*="Mealie"]')
    for (var a = 0; a < attrs.length; a++) ['placeholder', 'title', 'aria-label', 'alt'].forEach(function (x) {
      var v = attrs[a].getAttribute(x); if (v && NAME.test(v)) attrs[a].setAttribute(x, v.replace(NAMES, 'HomeZone'))
    })
    if (NAME.test(document.title)) document.title = document.title.replace(NAMES, 'HomeZone')
  }
  var NAME = /\bMealie\b/, NAMES = /\bMealie\b/g
  // Links out to Mealie's project: hidden by a stylesheet, so they never flash up.
  var css = document.createElement('style')
  css.textContent = 'a[href*="mealie-recipes"],a[href*="docs.mealie.io"],a[href*="github.com/sponsors/hay-kot"],a[href*="discord.gg/PfByzb5EKH"]{display:none!important}'
  ;(document.head || document.documentElement).appendChild(css)
  function add() {
    brand()
    var links = document.querySelectorAll(MEAL)
    for (var i = 0; i < links.length; i++) {
      var meal = links[i]
      if (meal.nextElementSibling && meal.nextElementSibling.hasAttribute('data-homezone-planner')) continue
      var item = meal.cloneNode(true) // a copy carries no Vue click handler: a plain link, full page load
      item.setAttribute('href', '/planner')
      item.setAttribute('data-homezone-planner', '')
      item.removeAttribute('aria-current')
      item.classList.remove('v-list-item--active')
      var title = item.querySelector('.v-list-item-title')
      if (title) title.textContent = 'Daily Planner'
      var path = item.querySelector('svg path')
      if (path) path.setAttribute('d', ICON)
      meal.parentNode.insertBefore(item, meal.nextSibling)
    }
  }
  var queued = false
  new MutationObserver(function () {
    if (queued) return
    queued = true
    requestAnimationFrame(function () { queued = false; add() })
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true })
  add()
})()
