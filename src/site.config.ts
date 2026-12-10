export const SITE = {
  name: 'Tradeoff Lab',
  tagline: 'Interactive explanations of the laws that govern software systems.',
  description:
    'Play with the math behind performance, scalability and distributed systems: Amdahl’s law, queueing theory, Bloom filters and more. Free interactive explorables.',
  repo: 'https://github.com/unfaint/darkfactory-one',
} as const;

export const CATEGORIES: Record<string, string> = {
  performance: 'Performance & scalability',
  queueing: 'Queues & latency',
  'data-structures': 'Probabilistic data structures',
  distributed: 'Distributed systems',
  reliability: 'Reliability',
};
