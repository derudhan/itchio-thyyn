import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..'),
    ASSETS_DIR = join(ROOT, 'assets'),
    RASTER_EXTS = new Set(['.png', '.jpg', '.jpeg']),
    REF_FILES = ['src/profile.json', 'src/styles.css', 'src/content.html'];

function collectRasterFiles(dir: string): string[] {
    if (!existsSync(dir)) return [];
    const results: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectRasterFiles(full));
        } else if (RASTER_EXTS.has(extname(entry.name).toLowerCase())) {
            results.push(full);
        }
    }
    return results.sort();
}

function toPosixRel(fullPath: string): string {
    return relative(ROOT, fullPath).replaceAll('\\', '/');
}

function formatKB(bytes: number): string {
    return `${(bytes / 1024).toFixed(1)} KB`;
}

const ffmpegCheck = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
if (ffmpegCheck.error || ffmpegCheck.status !== 0) {
    console.error('ffmpeg is required to optimize assets to WebP. Install ffmpeg and ensure it is on PATH.');
    process.exit(1);
}

const files = collectRasterFiles(ASSETS_DIR);
if (files.length === 0) {
    console.log('All raster assets in assets/ are already optimized.');
    process.exit(0);
}

const replacements: [string, string][] = [];
let totalBefore = 0,
    totalAfter = 0;

for (const src of files) {
    const ext = extname(src),
        dst = src.slice(0, -ext.length) + '.webp',
        relSrc = toPosixRel(src),
        relDst = toPosixRel(dst),
        srcSize = statSync(src).size;

    const result = spawnSync(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-c:v', 'libwebp', '-quality', '90', '-compression_level', '6', dst],
        { stdio: 'inherit' },
    );

    if (result.error || result.status !== 0 || !existsSync(dst)) {
        if (existsSync(dst)) unlinkSync(dst);
        console.error(`Failed to convert ${relSrc}`);
        process.exit(1);
    }

    const dstSize = statSync(dst).size;
    if (dstSize > 0 && dstSize < srcSize) {
        unlinkSync(src);
        replacements.push([relSrc, relDst]);
        totalBefore += srcSize;
        totalAfter += dstSize;
        const pct = ((1 - dstSize / srcSize) * 100).toFixed(1);
        console.log(`${relSrc} -> ${relDst}  (${formatKB(srcSize)} -> ${formatKB(dstSize)}, -${pct}%)`);
    } else {
        unlinkSync(dst);
        console.log(`Kept ${relSrc} (${formatKB(srcSize)} — WebP was not smaller)`);
    }
}

if (replacements.length > 0) {
    for (const relFile of REF_FILES) {
        const fullPath = join(ROOT, relFile);
        if (!existsSync(fullPath)) continue;
        const original = readFileSync(fullPath, 'utf-8');
        let updated = original;
        for (const [from, to] of replacements) {
            updated = updated.replaceAll(from, to);
        }
        if (updated !== original) {
            writeFileSync(fullPath, updated, 'utf-8');
            console.log(`Updated references in ${relFile}`);
        }
    }

    const saved = totalBefore - totalAfter,
        pctTotal = ((saved / totalBefore) * 100).toFixed(1);
    console.log(`\nTotal: ${formatKB(totalBefore)} -> ${formatKB(totalAfter)} (saved ${formatKB(saved)}, -${pctTotal}%)`);
}
