import https from 'node:https';

import { fetchForum, fetchHome, fetchTopic } from '../index';

const live = process.env.LIVE === '1' ? test : test.skip;

// jest-expo mocks the native fetch module, so requests need a real transport.
const nodeFetch = (url: string, init: RequestInit) =>
  new Promise((resolve, reject) => {
    const headers = init.headers as Record<string, string>;
    const request = https.get(url, { headers }, (response) => {
      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        response.resume();
        reject(new Error('unexpected redirect'));
        return;
      }
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () =>
        resolve({
          ok: status >= 200 && status < 300,
          status,
          url,
          headers: new Map(Object.entries(response.headers)),
          text: async () => Buffer.concat(chunks).toString('utf8'),
        }),
      );
    });
    request.on('error', reject);
    init.signal?.addEventListener('abort', () => request.destroy(new Error('aborted')));
  });

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = nodeFetch as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const pause = () => new Promise((resolve) => setTimeout(resolve, 2500));

live(
  'home, forum and topic parse from the live site',
  async () => {
    const { categories } = await fetchHome();
    expect(categories.map((c) => c.id)).toEqual(expect.arrayContaining([16, 35, 17]));
    expect(categories.flatMap((c) => c.forums).length).toBeGreaterThan(20);

    await pause();
    const forum = await fetchForum(29);
    expect(forum.forum.id).toBe(29);
    expect(forum.topics.length).toBeGreaterThan(10);
    expect(forum.pagination.totalPages).toBeGreaterThan(1);

    await pause();
    const summary = forum.topics.find((t) => !t.pinned && t.movedToForumId === null);
    if (!summary) throw new Error('no ordinary topic in the listing');
    const topic = await fetchTopic(summary.id);
    expect(topic.topic).toMatchObject({ id: summary.id, title: summary.title });
    expect(topic.posts.length).toBeGreaterThan(0);
    for (const post of topic.posts) {
      expect(post.author.name).not.toBe('');
      expect(post.date).toBeGreaterThan(Date.UTC(2000, 0));
    }

    console.log(
      JSON.stringify({
        categories: categories.map((c) => [c.id, c.forums.length]),
        forum: { topics: forum.topics.length, ...forum.pagination },
        topic: { id: topic.topic.id, posts: topic.posts.length, ...topic.pagination },
      }),
    );
  },
  90_000,
);
