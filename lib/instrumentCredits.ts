// The instrument recordings' sources and licences, for the Credits page
// (app/credits/page.tsx). The full per-file list is in
// public/sounds/instruments/CREDITS.md.

export interface SampleSource {
  name: string;
  author: string;
  licence: string;
  licenceUrl: string;
  url: string;
  used: string;
}

export const SAMPLE_SOURCES: SampleSource[] = [
  {
    name: "Versilian Community Sample Library (VCSL)",
    author: "Versilian Studios (Sam Gossner) and contributors",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    url: "https://github.com/sgossner/VCSL",
    used: "darbuka, riq, claves, drum kit, agogô bell, taiko rim; recorder, xylophone, glockenspiel, hand chimes, marimba, psaltery, balafon; claps and a drum",
  },
  {
    name: "VSCO 2 Community Edition",
    author: "Versilian Studios (Sam Gossner)",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    url: "https://github.com/sgossner/VSCO-2-CE",
    used: "the plucked double bass; Class Mode's orchestra: violin, cello (bowed and plucked), flute, clarinet, trumpet, French horn, harp, timpani, xylophone, glockenspiel",
  },
  {
    name: "Freesound",
    author: "barisbozkurt (bendir, CompMusic project, played by Eren Ergen), Sassaby (timbales, surdo), mmiron (tabla), DSISStudios (finger snaps), brettrader (stomp)",
    licence: "CC0 1.0 (each sound)",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    url: "https://freesound.org",
    used: "frame drum (bendir), paila (timbales), surdo, tabla, finger snaps, stomp",
  },
  {
    name: "FluidR3_GM SoundFont",
    author: "Frank Wen (packaging by Toby Smithe)",
    licence: "MIT",
    licenceUrl: "https://opensource.org/license/mit",
    url: "https://deb.debian.org/debian/pool/main/f/fluid-soundfont/",
    used: "nylon-string guitar, koto, sitar strings, taiko",
  },
];

export const FLUIDR3_MIT_NOTICE = `Copyright (c) 2000-2002, 2008 Frank Wen <getfrank@gmail.com>
Copyright (c) 2008 Toby Smithe

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
