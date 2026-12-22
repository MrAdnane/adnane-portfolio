// Automatic skill logos: resolve a skill name typed in the admin
// dashboard to a simple-icons slug. Curated aliases cover names whose
// slug is not obvious (Node.js -> nodedotjs, C++ -> cplusplus...);
// anything else falls back to a normalized slug tried against the
// simple-icons CDN, and the icon component falls back to the amber
// mark if the CDN has no such logo. Skills already bundled in
// icons.tsx never hit the CDN.

const ALIASES: Record<string, string> = {
  // Languages
  javascript: 'javascript', js: 'javascript',
  typescript: 'typescript', ts: 'typescript',
  html: 'html5', html5: 'html5',
  css: 'css3', css3: 'css3',
  php: 'php', python: 'python',
  'c++': 'cplusplus', cpp: 'cplusplus',
  'c#': 'csharp', csharp: 'csharp',
  c: 'c', java: 'java', kotlin: 'kotlin', swift: 'swift',
  go: 'go', golang: 'go', rust: 'rust', ruby: 'ruby',
  dart: 'dart', scala: 'scala', perl: 'perl', lua: 'lua',
  r: 'r', matlab: 'matlab', haskell: 'haskell', elixir: 'elixir',
  erlang: 'erlang', clojure: 'clojure', groovy: 'groovy',
  'objective-c': 'objectivec', objc: 'objectivec',
  sql: 'mysql', bash: 'gnubash', shell: 'gnubash',
  powershell: 'powershell', solidity: 'solidity',
  // Frontend
  react: 'react', 'react.js': 'react', reactjs: 'react',
  'react native': 'react', reactnative: 'react',
  vue: 'vuedotjs', 'vue.js': 'vuedotjs', vuejs: 'vuedotjs',
  angular: 'angular', angularjs: 'angular',
  svelte: 'svelte', sveltekit: 'svelte',
  'next.js': 'nextdotjs', nextjs: 'nextdotjs', next: 'nextdotjs',
  nuxt: 'nuxt', 'nuxt.js': 'nuxt',
  gatsby: 'gatsby', astro: 'astro', remix: 'remix',
  'ember.js': 'emberdotjs', ember: 'emberdotjs',
  'backbone.js': 'backbonedotjs',
  jquery: 'jquery', bootstrap: 'bootstrap',
  'tailwind css': 'tailwindcss', tailwind: 'tailwindcss',
  tailwindcss: 'tailwindcss',
  sass: 'sass', scss: 'sass', less: 'less',
  redux: 'redux', vite: 'vite', webpack: 'webpack',
  babel: 'babel', eslint: 'eslint', prettier: 'prettier',
  'three.js': 'threedotjs', threejs: 'threedotjs',
  'd3.js': 'd3', d3: 'd3', 'chart.js': 'chartdotjs',
  leaflet: 'leaflet', mapbox: 'mapbox', storybook: 'storybook',
  electron: 'electron', flutter: 'flutter', ionic: 'ionic',
  capacitor: 'capacitor', expo: 'expo', tauri: 'tauri',
  // Backend
  'node.js': 'nodedotjs', nodejs: 'nodedotjs', node: 'nodedotjs',
  express: 'express', 'express.js': 'express',
  nestjs: 'nestjs', 'nest.js': 'nestjs',
  laravel: 'laravel', symfony: 'symfony',
  django: 'django', flask: 'flask', fastapi: 'fastapi',
  'spring boot': 'springboot', spring: 'spring',
  'ruby on rails': 'rubyonrails', rails: 'rubyonrails',
  '.net': 'dotnet', dotnet: 'dotnet', 'asp.net': 'dotnet',
  blazor: 'blazor', deno: 'deno', bun: 'bun',
  graphql: 'graphql', prisma: 'prisma',
  'socket.io': 'socketdotio', socketio: 'socketdotio',
  wordpress: 'wordpress', drupal: 'drupal', joomla: 'joomla',
  shopify: 'shopify', woocommerce: 'woocommerce',
  strapi: 'strapi', ghost: 'ghost', contentful: 'contentful',
  sanity: 'sanity', hasura: 'hasura', supabase: 'supabase',
  firebase: 'firebase', appwrite: 'appwrite',
  // Databases
  mysql: 'mysql', postgresql: 'postgresql', postgres: 'postgresql',
  mongodb: 'mongodb', mongo: 'mongodb',
  sqlite: 'sqlite', mariadb: 'mariadb', redis: 'redis',
  elasticsearch: 'elasticsearch', cassandra: 'apachecassandra',
  'apache cassandra': 'apachecassandra', neo4j: 'neo4j',
  rabbitmq: 'rabbitmq', 'apache kafka': 'apachekafka', kafka: 'apachekafka',
  // DevOps / cloud / tools
  docker: 'docker', kubernetes: 'kubernetes', k8s: 'kubernetes',
  git: 'git', github: 'github', gitlab: 'gitlab', bitbucket: 'bitbucket',
  'github actions': 'githubactions', jenkins: 'jenkins',
  'travis ci': 'travisci', circleci: 'circleci',
  terraform: 'terraform', ansible: 'ansible',
  nginx: 'nginx', apache: 'apache', linux: 'linux', ubuntu: 'ubuntu',
  debian: 'debian', macos: 'macos', windows: 'windows',
  android: 'android', ios: 'ios', apple: 'apple',
  aws: 'amazonwebservices', 'amazon web services': 'amazonwebservices',
  azure: 'microsoftazure', 'microsoft azure': 'microsoftazure',
  gcp: 'googlecloud', 'google cloud': 'googlecloud',
  vercel: 'vercel', netlify: 'netlify', heroku: 'heroku',
  digitalocean: 'digitalocean', cloudflare: 'cloudflare',
  render: 'render', railway: 'railway', 'fly.io': 'flydotio',
  prometheus: 'prometheus', grafana: 'grafana',
  sentry: 'sentry', postman: 'postman', swagger: 'swagger',
  figma: 'figma', sketch: 'sketch', canva: 'canva',
  blender: 'blender', unity: 'unity', 'unreal engine': 'unrealengine',
  jest: 'jest', vitest: 'vitest', cypress: 'cypress',
  playwright: 'playwright', selenium: 'selenium',
  npm: 'npm', yarn: 'yarn', pnpm: 'pnpm',
  gradle: 'gradle', maven: 'apachemaven', cmake: 'cmake',
  jira: 'jira', trello: 'trello', notion: 'notion',
  slack: 'slack', discord: 'discord', telegram: 'telegram',
  whatsapp: 'whatsapp', stripe: 'stripe', paypal: 'paypal',
  // Data / AI
  tensorflow: 'tensorflow', pytorch: 'pytorch',
  pandas: 'pandas', numpy: 'numpy',
  'scikit-learn': 'scikitlearn', sklearn: 'scikitlearn',
  openai: 'openai', huggingface: 'huggingface',
  'apache spark': 'apachespark', spark: 'apachespark',
  json: 'json', yaml: 'yaml', markdown: 'markdown',
  'vs code': 'visualstudiocode', vscode: 'visualstudiocode',
  'visual studio code': 'visualstudiocode',
  'android studio': 'androidstudio', xcode: 'xcode',
  vim: 'vim', neovim: 'neovim',
};

// Skills with no brand logo by design: they keep the amber line mark
// and never trigger a CDN request.
const NON_BRAND = new Set([
  'responsive design', 'rest apis', 'rest api', 'jwt',
  'problem solving', 'algorithms', 'data structures',
  'object oriented programming', 'oop', 'agile', 'scrum',
  'uml', 'unit testing', 'testing', 'debugging',
]);

export function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Resolve a skill name to a simple-icons slug, or null when the skill
 * has no brand logo (known non-brand) or the name is unusable.
 * Unknown names get a normalized slug to try on the CDN.
 */
export function resolveSkillIconSlug(name: string): string | null {
  const key = normalizeSkillName(name);
  if (!key || NON_BRAND.has(key)) return null;
  if (ALIASES[key]) return ALIASES[key];
  const slug = key
    .replace(/\+\+/g, 'plusplus')
    .replace(/#/g, 'sharp')
    .replace(/\.js\b/g, 'dotjs')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
  return /^[a-z0-9]+$/.test(slug) ? slug : null;
}

export function skillIconCdnUrl(slug: string): string {
  return `https://cdn.simpleicons.org/${slug}`;
}
