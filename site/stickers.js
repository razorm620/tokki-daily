// Little drawings used around the site. Use one with sticker("star")
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <symbol id="star" viewBox="0 0 40 40"><path d="m20 3 5 11.500 12.500 1.200-9.500 8.300 2.900 12.300L20 29.800 9.100 36.300 12 24 2.500 15.700 15 14.500Z" fill="currentColor" stroke="#2a1c7a" stroke-width="2.500" stroke-linejoin="round"/></symbol>
  <symbol id="heart" viewBox="0 0 40 40"><path d="M20 35C-6 17 9-2 20 11 31-2 46 17 20 35Z" fill="currentColor" stroke="#2a1c7a" stroke-width="2.500"/><path d="M10 13q2-4 6-3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></symbol>
  <symbol id="daisy" viewBox="0 0 40 40"><g fill="currentColor" stroke="#2a1c7a" stroke-width="2"><circle cx="20" cy="9" r="7"/><circle cx="30.500" cy="16.500" r="7"/><circle cx="26.500" cy="29" r="7"/><circle cx="13.500" cy="29" r="7"/><circle cx="9.500" cy="16.500" r="7"/></g><circle cx="20" cy="20" r="7.500" fill="#fff04a" stroke="#2a1c7a" stroke-width="2"/></symbol>
  <symbol id="butterfly" viewBox="0 0 40 40"><g fill="currentColor" stroke="#2a1c7a" stroke-width="2.500" stroke-linejoin="round"><path d="M20 20C14 4 2 4 3 13s9 9 17 7ZM20 20C26 4 38 4 37 13s-9 9-17 7ZM20 20c-10 0-14 6-10 12s9 0 10-12ZM20 20c10 0 14 6 10 12s-9 0-10-12Z"/></g></symbol>
  <symbol id="smile" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="currentColor" stroke="#2a1c7a" stroke-width="2.500"/><path d="M14 14v4M26 14v4M11 23q9 11 18 0" fill="none" stroke="#2a1c7a" stroke-width="3" stroke-linecap="round"/></symbol>
</svg>`);
const sticker = name => `<svg class="sticker ${name}" aria-hidden="true"><use href="#${name}"/></svg>`;
for (const spot of document.querySelectorAll("[data-sticker]")) spot.insertAdjacentHTML("beforeend", sticker(spot.dataset.sticker));
