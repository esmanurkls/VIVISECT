export interface Sample {
  id: string;
  name: string;
  tagline: string;
  nameTr: string;
  taglineTr: string;
  buggy: string;
  fixed: string;
}

export const SAMPLES: Sample[] = [
  {
    id: 'race',
    name: 'The Last Lantern',
    tagline: 'Race condition',
    nameTr: 'Son Fener',
    taglineTr: 'Yarış durumu',
    buggy: `// Two shoppers try to buy the last lantern at the same moment.
const inventory = { lantern: 1 };
const orders = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function chargeCard(user) {
  await wait(30); // payment gateway latency
  return true;
}

async function reserveStock(sku, user) {
  const stock = inventory[sku];
  if (stock <= 0) throw new Error('Out of stock');
  await chargeCard(user); // other requests sneak in here
  inventory[sku] = stock - 1;
}

async function checkout(user, sku) {
  await reserveStock(sku, user);
  orders.push({ user, sku });
}

async function main() {
  await Promise.allSettled([checkout('ada', 'lantern'), checkout('linus', 'lantern')]);
  console.log('orders:', orders.length, 'stock left:', inventory.lantern);
  console.assert(orders.length === 1, \`Sold \${orders.length} lanterns but only had 1\`);
}

main();
`,
    fixed: `// Two shoppers try to buy the last lantern at the same moment.
const inventory = { lantern: 1 };
const orders = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function chargeCard(user) {
  await wait(30); // payment gateway latency
  return true;
}

async function reserveStock(sku, user) {
  if (inventory[sku] <= 0) throw new Error('Out of stock');
  inventory[sku] -= 1; // claim the unit BEFORE awaiting
  try {
    await chargeCard(user);
  } catch (err) {
    inventory[sku] += 1; // give it back if payment fails
    throw err;
  }
}

async function checkout(user, sku) {
  await reserveStock(sku, user);
  orders.push({ user, sku });
}

async function main() {
  await Promise.allSettled([checkout('ada', 'lantern'), checkout('linus', 'lantern')]);
  console.log('orders:', orders.length, 'stock left:', inventory.lantern);
  console.assert(orders.length === 1, \`Sold \${orders.length} lanterns but only had 1\`);
}

main();
`
  },
  {
    id: 'loop',
    name: 'Endless Séance',
    tagline: 'Infinite loop',
    nameTr: 'Bitmeyen Seans',
    taglineTr: 'Sonsuz döngü',
    buggy: `// Keep calling the spirit API until it answers.
function fetchSpirit(attempt) {
  return attempt >= 3 ? { ok: true, ghost: 'Casper' } : { ok: false };
}

function summonWithRetry() {
  let attempt = 0;
  let res = fetchSpirit(attempt);
  while (!res.ok) {
    res = fetchSpirit(attempt); // retries... with the same attempt
  }
  return res.ghost;
}

console.log('Summoned:', summonWithRetry());
`,
    fixed: `// Keep calling the spirit API until it answers.
function fetchSpirit(attempt) {
  return attempt >= 3 ? { ok: true, ghost: 'Casper' } : { ok: false };
}

function summonWithRetry(maxAttempts = 10) {
  let attempt = 0;
  let res = fetchSpirit(attempt);
  while (!res.ok) {
    attempt++;
    if (attempt > maxAttempts) throw new Error('Spirit never answered');
    res = fetchSpirit(attempt);
  }
  return res.ghost;
}

console.log('Summoned:', summonWithRetry());
`
  },
  {
    id: 'null',
    name: 'The Faceless Guest',
    tagline: 'Null crash',
    nameTr: 'Yüzsüz Misafir',
    taglineTr: 'Null çökmesi',
    buggy: `const guests = [
  { id: 1, name: 'Mina', profile: { avatar: '🎃' } },
  { id: 2, name: 'Vlad' }, // signed up, no profile yet
];

function findGuest(id) {
  return guests.find((g) => g.id === id);
}

function avatarOf(guest) {
  return guest.profile.avatar;
}

function renderBadge(id) {
  const guest = findGuest(id);
  return guest.name + ' ' + avatarOf(guest);
}

console.log(renderBadge(1));
console.log(renderBadge(2));
`,
    fixed: `const guests = [
  { id: 1, name: 'Mina', profile: { avatar: '🎃' } },
  { id: 2, name: 'Vlad' }, // signed up, no profile yet
];

function findGuest(id) {
  return guests.find((g) => g.id === id);
}

function avatarOf(guest) {
  return guest.profile?.avatar ?? '👻';
}

function renderBadge(id) {
  const guest = findGuest(id);
  if (!guest) return 'Unknown guest';
  return guest.name + ' ' + avatarOf(guest);
}

console.log(renderBadge(1));
console.log(renderBadge(2));
`
  },
  {
    id: 'recursion',
    name: 'The Crypt That Loops',
    tagline: 'Stack overflow',
    nameTr: 'Kendine Dönen Mahzen',
    taglineTr: 'Yığın taşması',
    buggy: `// Count every soul in a haunted family tree.
const root = { name: 'Elder', children: [] };
const heir = { name: 'Heir', children: [root] }; // a cycle back to the root!
root.children.push(heir);

function countSouls(node) {
  let total = 1;
  for (const child of node.children) total += countSouls(child);
  return total;
}

console.log('Souls:', countSouls(root));
`,
    fixed: `// Count every soul in a haunted family tree.
const root = { name: 'Elder', children: [] };
const heir = { name: 'Heir', children: [root] }; // a cycle back to the root!
root.children.push(heir);

function countSouls(node, seen = new Set()) {
  if (seen.has(node)) return 0; // already counted
  seen.add(node);
  let total = 1;
  for (const child of node.children) total += countSouls(child, seen);
  return total;
}

console.log('Souls:', countSouls(root));
`
  }
];

export const DEFAULT_PASTE = `// Paste any self-contained JavaScript or TypeScript.
// Every named function becomes a building. Call something at the bottom so it runs.

function divide(a: number, b: number) {
  if (b === 0) throw new Error('Division by zero');
  return a / b;
}

function average(values: number[]) {
  return divide(values.reduce((s, v) => s + v, 0), values.length);
}

console.log(average([3, 4, 5]));
console.log(average([]));
`;

export const sampleName = (s: Sample, lang: 'en' | 'tr') => (lang === 'tr' ? s.nameTr : s.name);
export const sampleTagline = (s: Sample, lang: 'en' | 'tr') => (lang === 'tr' ? s.taglineTr : s.tagline);
