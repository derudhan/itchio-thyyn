import autoprefixer from 'autoprefixer';
import postcss from 'postcss';

import cssnano from 'cssnano';

export default async function (src: string, reduceIdents: boolean = false): Promise<string> {
    return (
        await postcss([
            cssnano({
                preset: [
                    'advanced',
                    {
                        discardOverridden: false,
                        discardUnused: false,
                        reduceIdents,
                    },
                ],
                plugins: [autoprefixer],
            }),
        ]).process(src, { from: undefined })
    ).css;
}
