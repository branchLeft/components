import { describe, it, expect } from 'vitest';
import { contrastRatio, hexToRgb, srgbChannelToLinear } from './contrastRatio';

describe('hexToRgb', () => {
  it('splits #rrggbb into its three 8-bit channels, in order', () => {
    expect(hexToRgb('#336699')).toEqual([0x33, 0x66, 0x99]);
    expect(hexToRgb('#ff0001')).toEqual([255, 0, 1]);
  });

  it('reads upper-case digits and ignores surrounding whitespace', () => {
    expect(hexToRgb('  #AbCdEf\n')).toEqual([0xab, 0xcd, 0xef]);
  });

  it.each(['#fff', '336699', '#33669', '#3366999', '#33669g', '#336699ff', '', 'rgb(0, 0, 0)'])(
    'rejects %j, which is not #rrggbb',
    (input) => {
      expect(() => hexToRgb(input)).toThrow(`Expected a #rrggbb hex colour, got: ${input}`);
    }
  );
});

describe('srgbChannelToLinear', () => {
  it('maps the ends of the 8-bit range to 0 and 1', () => {
    expect(srgbChannelToLinear(0)).toBe(0);
    expect(srgbChannelToLinear(255)).toBeCloseTo(1, 12);
  });

  // 10/255 = 0.0392 is the last 8-bit value at or under the 0.04045 threshold; 11/255 = 0.0431 is the first over it.
  it('is linear up to the WCAG threshold and a 2.4 power curve above it', () => {
    expect(srgbChannelToLinear(10)).toBeCloseTo(10 / 255 / 12.92, 12);
    expect(srgbChannelToLinear(11)).toBeCloseTo(Math.pow((11 / 255 + 0.055) / 1.055, 2.4), 12);
    expect(srgbChannelToLinear(11)).not.toBeCloseTo(11 / 255 / 12.92, 6);
  });

  it('rises with the channel value across the threshold', () => {
    const values: number[] = [0, 1, 10, 11, 12, 128, 254, 255].map(srgbChannelToLinear);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('contrastRatio', () => {
  it('gives the WCAG maximum for black on white, in either order', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 10);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 10);
  });

  it('gives 1 for identical colours', () => {
    expect(contrastRatio('#336699', '#336699')).toBe(1);
  });

  // The pair either side of the 4.5:1 text floor on white: #767676 passes it, #777777 does not.
  it('matches the published WCAG ratios either side of the 4.5:1 text floor', () => {
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('weights the channels by luminance: green is lighter than red, red lighter than blue', () => {
    const onBlack = (hex: string): number => contrastRatio(hex, '#000000');
    expect(onBlack('#00ff00')).toBeCloseTo(15.3, 1);
    expect(onBlack('#ff0000')).toBeCloseTo(5.25, 2);
    expect(onBlack('#0000ff')).toBeCloseTo(2.44, 2);
  });

  it('is the same whichever colour is given first', () => {
    expect(contrastRatio('#123456', '#fedcba')).toBe(contrastRatio('#fedcba', '#123456'));
  });

  it('rejects a colour that is not #rrggbb, in either position', () => {
    expect(() => contrastRatio('#fff', '#000000')).toThrow('Expected a #rrggbb hex colour');
    expect(() => contrastRatio('#000000', 'black')).toThrow('Expected a #rrggbb hex colour');
  });
});
