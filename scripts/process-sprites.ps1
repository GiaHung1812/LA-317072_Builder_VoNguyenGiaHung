# Studio Sprite Processor for Car Match (Tokyo Rooftop Night Edition)
# - Border flood-fill chroma-key removal + green despill
# - Tight crop + 90 deg rotation (facing +X RIGHT) + HighQualityBicubic downscale
# - Selective HSV cobalt-blue paint remapping (preserves ink lines, tinted glass, white stripes, red taillights & amber bus windows)

Add-Type -AssemblyName System.Drawing

$csharp = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class SpriteProcessor {
    private static void RgbToHsv(byte r, byte g, byte b, out double h, out double s, out double v) {
        double rf = r / 255.0, gf = g / 255.0, bf = b / 255.0;
        double max = Math.Max(rf, Math.Max(gf, bf));
        double min = Math.Min(rf, Math.Min(gf, bf));
        double d = max - min;
        v = max;
        s = max <= 0.0001 ? 0.0 : d / max;
        if (d <= 0.0001) {
            h = 0.0;
        } else if (max == rf) {
            h = 60.0 * (((gf - bf) / d) % 6.0);
        } else if (max == gf) {
            h = 60.0 * (((bf - rf) / d) + 2.0);
        } else {
            h = 60.0 * (((rf - gf) / d) + 4.0);
        }
        if (h < 0) h += 360.0;
    }

    private static void HsvToRgb(double h, double s, double v, out byte r, out byte g, out byte b) {
        h = ((h % 360.0) + 360.0) % 360.0;
        s = Math.Max(0.0, Math.Min(1.0, s));
        v = Math.Max(0.0, Math.Min(1.0, v));
        double c = v * s;
        double x = c * (1.0 - Math.Abs((h / 60.0) % 2.0 - 1.0));
        double m = v - c;
        double rf = 0, gf = 0, bf = 0;
        if (h < 60) { rf = c; gf = x; }
        else if (h < 120) { rf = x; gf = c; }
        else if (h < 180) { gf = c; bf = x; }
        else if (h < 240) { gf = x; bf = c; }
        else if (h < 300) { rf = x; bf = c; }
        else { rf = c; bf = x; }
        r = (byte)Math.Max(0, Math.Min(255, (int)Math.Round((rf + m) * 255.0)));
        g = (byte)Math.Max(0, Math.Min(255, (int)Math.Round((gf + m) * 255.0)));
        b = (byte)Math.Max(0, Math.Min(255, (int)Math.Round((bf + m) * 255.0)));
    }

    public static Bitmap RemoveChromaAndCrop(string inputPath, bool rotateRight, int targetLongSide) {
        using (Bitmap srcOrig = new Bitmap(inputPath))
        using (Bitmap bmp = new Bitmap(srcOrig.Width, srcOrig.Height, PixelFormat.Format32bppArgb)) {
            using (Graphics g = Graphics.FromImage(bmp)) {
                g.DrawImage(srcOrig, 0, 0, srcOrig.Width, srcOrig.Height);
            }

            int w = bmp.Width;
            int h = bmp.Height;
            Rectangle rect = new Rectangle(0, 0, w, h);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int bytes = Math.Abs(data.Stride) * h;
            byte[] px = new byte[bytes];
            Marshal.Copy(data.Scan0, px, 0, bytes);
            int stride = data.Stride;

            bool[] isBg = new bool[w * h];
            Queue<int> q = new Queue<int>();

            Func<int, int, bool> isChromaGreen = (x, y) => {
                int idx = y * stride + x * 4;
                byte b = px[idx], g = px[idx + 1], r = px[idx + 2];
                int maxRB = Math.Max(r, b);
                return g > 115 && (g - maxRB) > 36;
            };

            // Seed BFS along all 4 image borders
            for (int x = 0; x < w; x++) {
                if (isChromaGreen(x, 0)) { isBg[x] = true; q.Enqueue(x); }
                if (isChromaGreen(x, h - 1)) { int k = (h - 1) * w + x; isBg[k] = true; q.Enqueue(k); }
            }
            for (int y = 1; y < h - 1; y++) {
                if (isChromaGreen(0, y)) { int k = y * w; isBg[k] = true; q.Enqueue(k); }
                if (isChromaGreen(w - 1, y)) { int k = y * w + (w - 1); isBg[k] = true; q.Enqueue(k); }
            }

            int[] dx = { -1, 1, 0, 0 };
            int[] dy = { 0, 0, -1, 1 };

            while (q.Count > 0) {
                int cur = q.Dequeue();
                int cx = cur % w, cy = cur / w;
                for (int i = 0; i < 4; i++) {
                    int nx = cx + dx[i], ny = cy + dy[i];
                    if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                    int nk = ny * w + nx;
                    if (isBg[nk]) continue;
                    if (isChromaGreen(nx, ny)) {
                        isBg[nk] = true;
                        q.Enqueue(nk);
                    }
                }
            }

            // Apply transparency + 2-pixel green despill & anti-alias edge feather
            int minX = w, minY = h, maxX = 0, maxY = 0;

            for (int y = 0; y < h; y++) {
                for (int x = 0; x < w; x++) {
                    int k = y * w + x;
                    int idx = y * stride + x * 4;
                    if (isBg[k]) {
                        px[idx] = 0; px[idx + 1] = 0; px[idx + 2] = 0; px[idx + 3] = 0;
                        continue;
                    }

                    // Check if within 2px of background for green-halo despill
                    bool nearBg = false;
                    for (int oy = -2; oy <= 2 && !nearBg; oy++) {
                        int ny = y + oy;
                        if (ny < 0 || ny >= h) continue;
                        for (int ox = -2; ox <= 2; ox++) {
                            int nx = x + ox;
                            if (nx < 0 || nx >= w) continue;
                            if (isBg[ny * w + nx]) { nearBg = true; break; }
                        }
                    }

                    if (nearBg) {
                        byte b = px[idx], g = px[idx + 1], r = px[idx + 2];
                        int maxRB = Math.Max(r, b);
                        int dom = g - maxRB;
                        if (dom > 0) {
                            // Despill green halo completely
                            px[idx + 1] = (byte)maxRB;
                            if (dom > 18) {
                                int a = Math.Max(0, 255 - (dom - 18) * 10);
                                px[idx + 3] = (byte)a;
                            }
                        }
                    }

                    if (px[idx + 3] > 25) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }

            Marshal.Copy(px, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);

            int pad = 6;
            minX = Math.Max(0, minX - pad);
            minY = Math.Max(0, minY - pad);
            maxX = Math.Min(w - 1, maxX + pad);
            maxY = Math.Min(h - 1, maxY + pad);
            int cw = Math.Max(1, maxX - minX + 1);
            int ch = Math.Max(1, maxY - minY + 1);

            Bitmap cropped = new Bitmap(cw, ch, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(cropped)) {
                g.Clear(Color.Transparent);
                g.DrawImage(bmp, new Rectangle(0, 0, cw, ch), new Rectangle(minX, minY, cw, ch), GraphicsUnit.Pixel);
            }

            if (rotateRight) {
                cropped.RotateFlip(RotateFlipType.Rotate90FlipNone);
            }

            int longSide = Math.Max(cropped.Width, cropped.Height);
            double scale = (double)targetLongSide / longSide;
            int outW = Math.Max(1, (int)Math.Round(cropped.Width * scale));
            int outH = Math.Max(1, (int)Math.Round(cropped.Height * scale));

            Bitmap resized = new Bitmap(outW, outH, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(resized)) {
                g.Clear(Color.Transparent);
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.CompositingQuality = CompositingQuality.HighQuality;
                g.DrawImage(cropped, 0, 0, outW, outH);
            }
            cropped.Dispose();
            return resized;
        }
    }

    public static Bitmap RecolorBluePaint(Bitmap src, double targetHue, double satMult, double valMult, bool stealthMystery) {
        Bitmap dst = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(dst)) {
            g.DrawImage(src, 0, 0);
        }

        int w = dst.Width, h = dst.Height;
        Rectangle rect = new Rectangle(0, 0, w, h);
        BitmapData data = dst.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        int bytes = Math.Abs(data.Stride) * h;
        byte[] px = new byte[bytes];
        Marshal.Copy(data.Scan0, px, 0, bytes);
        int stride = data.Stride;

        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int idx = y * stride + x * 4;
                byte a = px[idx + 3];
                if (a == 0) continue;

                byte b = px[idx], g = px[idx + 1], r = px[idx + 2];
                double hue, sat, val;
                RgbToHsv(r, g, b, out hue, out sat, out val);

                if (stealthMystery) {
                    // Desaturate and darken into matte tactical charcoal cover
                    double newSat = sat * 0.14;
                    double newVal = val * (sat < 0.18 && val > 0.65 ? 0.44 : 0.62);
                    byte nr, ng, nb;
                    HsvToRgb(220.0, newSat, newVal, out nr, out ng, out nb);
                    px[idx] = nb; px[idx + 1] = ng; px[idx + 2] = nr;
                    continue;
                }

                // Selective mask for cobalt blue paint (Hue 188..252 deg, Saturation > 0.20)
                if (hue >= 188.0 && hue <= 252.0 && sat >= 0.18 && val >= 0.12) {
                    // Smooth blend weight near mask edges so highlights/stripes stay seamless
                    double satWeight = Math.Min(1.0, (sat - 0.18) / 0.14);
                    double hueWeight = 1.0;
                    if (hue < 200.0) hueWeight = (hue - 188.0) / 12.0;
                    else if (hue > 240.0) hueWeight = (252.0 - hue) / 12.0;
                    double weight = Math.Max(0.0, Math.Min(1.0, satWeight * hueWeight));

                    // Preserve subtle natural hue variation across curved panels
                    double hueOffset = (hue - 216.0) * 0.35;
                    double newHue = targetHue + hueOffset;
                    double newSat = Math.Min(1.0, sat * satMult);
                    double newVal = Math.Min(1.0, val * valMult);

                    byte nr, ng, nb;
                    HsvToRgb(newHue, newSat, newVal, out nr, out ng, out nb);

                    px[idx]     = (byte)Math.Round(b * (1.0 - weight) + nb * weight);
                    px[idx + 1] = (byte)Math.Round(g * (1.0 - weight) + ng * weight);
                    px[idx + 2] = (byte)Math.Round(r * (1.0 - weight) + nr * weight);
                }
            }
        }

        Marshal.Copy(px, 0, data.Scan0, bytes);
        dst.UnlockBits(data);
        return dst;
    }
}
"@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies System.Drawing

$brainDir = "C:\Users\HAPPY\.gemini\antigravity\brain\5f9f8ac5-a186-4fc6-96f5-94e81d634edf"
$outDir = "d:\LA-317072_Builder_VoNguyenGiaHung\assets\sprites"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$coupeSrc   = Join-Path $brainDir "blue_coupe_topdown_sprite_1797441061654.jpg"
$busSrc     = Join-Path $brainDir "tokyo_blue_city_bus_sprite_1797441080124.jpg"
$barrierSrc = Join-Path $brainDir "rooftop_barrier_tile_1797441079330.jpg"

Write-Output "Processing master anime JDM sprites..."

$baseCar = [SpriteProcessor]::RemoveChromaAndCrop($coupeSrc, $true, 320)
$baseBus = [SpriteProcessor]::RemoveChromaAndCrop($busSrc, $true, 440)
$barrier = [SpriteProcessor]::RemoveChromaAndCrop($barrierSrc, $false, 192)

$barrier.Save((Join-Path $outDir "prop_barrier.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$baseCar.Save((Join-Path $outDir "car_blue.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$baseBus.Save((Join-Path $outDir "bus_blue.png"), [System.Drawing.Imaging.ImageFormat]::Png)

$variants = @(
    @{ name = "red";    hue = 353.0; sat = 1.12; val = 1.04 },
    @{ name = "yellow"; hue = 43.0;  sat = 1.10; val = 1.18 },
    @{ name = "green";  hue = 154.0; sat = 1.04; val = 1.00 },
    @{ name = "purple"; hue = 272.0; sat = 1.06; val = 1.00 },
    @{ name = "orange"; hue = 20.0;  sat = 1.16; val = 1.10 }
)

foreach ($v in $variants) {
    $c = [SpriteProcessor]::RecolorBluePaint($baseCar, $v.hue, $v.sat, $v.val, $false)
    $c.Save((Join-Path $outDir ("car_" + $v.name + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $c.Dispose()

    $b = [SpriteProcessor]::RecolorBluePaint($baseBus, $v.hue, $v.sat, $v.val, $false)
    $b.Save((Join-Path $outDir ("bus_" + $v.name + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $b.Dispose()
}

$mysteryCar = [SpriteProcessor]::RecolorBluePaint($baseCar, 220.0, 0.14, 0.56, $true)
$mysteryCar.Save((Join-Path $outDir "car_mystery.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$mysteryCar.Dispose()

$baseCar.Dispose()
$baseBus.Dispose()
$barrier.Dispose()

Get-ChildItem $outDir | Select-Object Name, Length
