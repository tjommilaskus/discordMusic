import { describe, expect, it } from 'vitest';
import type { Track } from 'discord-player';
import {
  PAGE_SIZE,
  buildNowPlayingEmbed,
  buildQueueEmbed,
  totalQueuePages,
  trackToInfo,
  type TrackInfo,
} from './embeds.js';

const track: TrackInfo = {
  title: 'Song',
  author: 'Artist',
  url: 'https://example.com/t',
  thumbnail: 'https://example.com/i.png',
  duration: '3:45',
  requestedBy: '<@1>',
};

function makeTracks(count: number): TrackInfo[] {
  return Array.from({ length: count }, (_, i) => ({ ...track, title: `Song ${i + 1}` }));
}

describe('buildNowPlayingEmbed', () => {
  it('shows title, url, duration, requester and queue size', () => {
    const json = buildNowPlayingEmbed(track, 2, 'off').toJSON();
    expect(json.title).toBe('Song');
    expect(json.url).toBe('https://example.com/t');
    expect(json.thumbnail?.url).toBe('https://example.com/i.png');
    expect(json.fields).toEqual([
      { name: 'Duration', value: '3:45', inline: true },
      { name: 'Requested by', value: '<@1>', inline: true },
      { name: 'Up next', value: '2 tracks', inline: true },
    ]);
    expect(json.footer).toBeUndefined();
  });

  it('says Nothing when the queue is empty and omits missing thumbnails', () => {
    const json = buildNowPlayingEmbed({ ...track, thumbnail: null }, 0, 'off').toJSON();
    expect(json.fields?.[2]?.value).toBe('Nothing');
    expect(json.thumbnail).toBeUndefined();
  });

  it('shows the loop mode in the footer when looping', () => {
    const json = buildNowPlayingEmbed(track, 0, 'track').toJSON();
    expect(json.footer?.text).toBe('Loop: track');
  });
});

describe('totalQueuePages', () => {
  it('is 1 for an empty queue', () => expect(totalQueuePages(0)).toBe(1));
  it('is 1 for exactly one page', () => expect(totalQueuePages(PAGE_SIZE)).toBe(1));
  it('rounds up past a page boundary', () => expect(totalQueuePages(PAGE_SIZE + 1)).toBe(2));
});

describe('buildQueueEmbed', () => {
  it('lists numbered tracks with the current track on top', () => {
    const json = buildQueueEmbed(track, makeTracks(2), 1).toJSON();
    expect(json.description).toContain('**Now playing:** [Song](https://example.com/t)');
    expect(json.description).toContain('**1.** [Song 1](https://example.com/t)');
    expect(json.description).toContain('**2.** [Song 2](https://example.com/t)');
    expect(json.footer?.text).toBe('Page 1/1 • 2 tracks queued');
  });

  it('paginates and numbers across pages', () => {
    const json = buildQueueEmbed(track, makeTracks(PAGE_SIZE + 1), 2).toJSON();
    expect(json.description).toContain(`**${PAGE_SIZE + 1}.**`);
    expect(json.description).not.toContain('**1.**');
    expect(json.footer?.text).toBe(`Page 2/2 • ${PAGE_SIZE + 1} tracks queued`);
  });

  it('clamps out-of-range pages', () => {
    const json = buildQueueEmbed(track, makeTracks(3), 99).toJSON();
    expect(json.footer?.text).toBe('Page 1/1 • 3 tracks queued');
  });

  it('handles an empty queue', () => {
    const json = buildQueueEmbed(track, [], 1).toJSON();
    expect(json.description).toContain('The queue is empty.');
  });
});

describe('trackToInfo', () => {
  it('maps discord-player track fields', () => {
    const info = trackToInfo({
      title: 'T',
      author: 'A',
      url: 'https://u',
      thumbnail: 'https://thumb',
      duration: '1:23',
      requestedBy: { id: '42' },
    } as unknown as Track);
    expect(info).toEqual({
      title: 'T',
      author: 'A',
      url: 'https://u',
      thumbnail: 'https://thumb',
      duration: '1:23',
      requestedBy: '<@42>',
    });
  });

  it('truncates very long titles and handles missing fields', () => {
    const info = trackToInfo({
      title: 'x'.repeat(300),
      author: 'A',
      url: 'https://u',
      thumbnail: '',
      duration: '1:23',
      requestedBy: null,
    } as unknown as Track);
    expect(info.title.length).toBe(100);
    expect(info.thumbnail).toBeNull();
    expect(info.requestedBy).toBe('unknown');
  });
});
