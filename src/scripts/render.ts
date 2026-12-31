import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface LinkItem {
    label: string;
    url: string;
}

interface ChipItem {
    label: string;
    accent?: boolean;
}

interface FeaturedItem {
    name: string;
    tag: string;
    url: string;
    cover: string;
}

interface MedalItem {
    image?: string;
    label?: string;
    color?: string;
    title?: string;
}

interface MyrtleRow {
    key: string;
    value: string;
    tone?: 'gold' | 'accent';
}

interface ProfileData {
    nav: {
        handle: string;
        links: LinkItem[];
        cta: LinkItem;
    };
    businessCard: {
        active: string;
        assistant: {
            name: string;
            showImage: boolean;
            image: string;
        };
        studio: {
            useImage: boolean;
            top: string;
            bottom: string;
            logo: string;
        };
        prtsLabel: string;
        region: string;
        gamesReleased: string;
        gamesInProgress: string;
        progressLabel: string;
        deptTop: string;
        deptMid: string;
        deptBottom: string;
        chips: ChipItem[];
    };
    doctor: {
        name: string;
        tag: string;
        level: number;
        roles: string;
        grade: string;
        myrtleUid: string;
        myrtleCardVersion: string;
        avatar: string;
        watermark: string;
    };
    featured: FeaturedItem[];
    medals: MedalItem[];
    myrtle: {
        tag: string;
        badge: string;
        status: string;
        note: string;
        ctaLabel: string;
        rows: MyrtleRow[];
    };
    footer: {
        eyebrow: string;
        title: string;
        sourceLabel: string;
        sourceUrl: string;
    };
}

const SRC_DIR = resolve(import.meta.dirname, '..');

function esc(value: string | number): string {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}

function getByPath(obj: unknown, path: string): string | number | undefined {
    let cur: unknown = obj;
    for (const key of path.split('.')) {
        if (cur === null || typeof cur !== 'object' || !(key in cur)) return undefined;
        cur = (cur as Record<string, unknown>)[key];
    }
    return typeof cur === 'string' || typeof cur === 'number' ? cur : undefined;
}

function centerOut<T>(items: T[]): T[] {
    const out: T[] = [];
    items.forEach((item, i) => (i > 0 && i % 2 === 0 ? out.unshift(item) : out.push(item)));
    return out;
}

function renderMedal(m: MedalItem): string {
    const titleAttr = m.title ? ` title="${esc(m.title)}"` : '';
    if (m.image) {
        return `<div class="custom-medal-img"${titleAttr}><img src="${esc(m.image)}"></div>`;
    }
    const color = m.color ? ` custom-medal-${esc(m.color)}` : '';
    return `<div class="custom-medal${color}"${titleAttr}><span>${esc(m.label ?? '')}</span></div>`;
}

function renderMedals(medals: MedalItem[]): string {
    const list = medals.slice(0, 9);
    if (list.length === 0) {
        return '<div class="custom-medals-empty">NO MEDALS DISPLAYED</div>';
    }
    if (list.length === 1) {
        return `<div class="custom-medals-row">\n${renderMedal(list[0])}\n</div>`;
    }
    const topCount = Math.ceil(list.length / 2);
    const row1 = centerOut(list.slice(0, topCount));
    const row2 = centerOut(list.slice(topCount));
    const sameParity = row1.length % 2 === row2.length % 2;
    const cls1 = sameParity ? 'custom-medals-row custom-medals-shift-l' : 'custom-medals-row';
    const cls2 = sameParity
        ? 'custom-medals-row custom-medals-row-offset custom-medals-shift-r'
        : 'custom-medals-row custom-medals-row-offset';
    return (
        `<div class="${cls1}">\n${row1.map(renderMedal).join('\n')}\n</div>\n` +
        `<div class="${cls2}">\n${row2.map(renderMedal).join('\n')}\n</div>`
    );
}

export function renderContent(): string {
    const template = readFileSync(resolve(SRC_DIR, 'content.html'), 'utf-8');
    const data = JSON.parse(readFileSync(resolve(SRC_DIR, 'profile.json'), 'utf-8')) as ProfileData;
    const pkg = JSON.parse(readFileSync(resolve(SRC_DIR, '../package.json'), 'utf-8')) as {
        itchUsername: string;
        version: string;
        author: { name: string };
    };
    const ctx = {
        ...data,
        name: pkg.author.name,
        NAME: pkg.author.name.toUpperCase(),
        handle: pkg.itchUsername,
        version: pkg.version.replace(/^v/i, ''),
    };

    const slots: Record<string, string> = {
        'nav-links': data.nav.links
            .map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`)
            .join('\n'),
        chips: data.businessCard.chips
            .map((c) => `<span class="custom-biz-chip${c.accent ? ' custom-chip-accent' : ''}">${esc(c.label)}</span>`)
            .join('\n'),
        featured: data.featured
            .map(
                (f) =>
                    `<a class="custom-featured-slot" href="${esc(f.url)}" target="_blank" rel="noopener">` +
                    `<img src="${esc(f.cover)}">` +
                    `<span class="custom-slot-tag">${esc(f.tag)}</span>` +
                    `<span class="custom-slot-name">${esc(f.name)}</span>` +
                    `</a>`,
            )
            .join('\n'),
        medals: renderMedals(data.medals),
        studio: data.businessCard.studio.useImage
            ? `<img class="custom-biz-studio-logo" src="${esc(data.businessCard.studio.logo)}">`
            : `<div class="custom-biz-studio">${esc(data.businessCard.studio.top)}<br>${esc(data.businessCard.studio.bottom)}</div>`,
        'assistant-image':
            data.businessCard.assistant.showImage && data.businessCard.assistant.image
                ? `<div class="custom-biz-operator-stage"><img class="custom-biz-operator" src="${esc(data.businessCard.assistant.image)}"></div>`
                : '',
        'myrtle-rows': data.myrtle.rows
            .map((r) => {
                const tone = r.tone ? ` custom-tone-${esc(r.tone)}` : '';
                return (
                    `<div class="custom-myrtle-row">` +
                    `<span class="custom-myrtle-row-k">${esc(r.key)}</span>` +
                    `<span class="custom-myrtle-row-v${tone}">${esc(r.value)}</span>` +
                    `</div>`
                );
            })
            .join('\n'),
    };

    return template
        .replace(/<!--\s*@([\w-]+)\s*-->/g, (match, name: string) => slots[name] ?? match)
        .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, path: string) => {
            const val = getByPath(ctx, path);
            return val === undefined ? match : esc(val);
        });
}
