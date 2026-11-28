using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Collections.Generic;

public class ImageProcessor {
    private static bool IsNearWhite(Bitmap bmp, int x, int y, int threshold) {
        Color c = bmp.GetPixel(x, y);
        return (c.R >= threshold && c.G >= threshold && c.B >= threshold);
    }

    public static void MakeOuterTransparentAndCrop(string srcPath, string destPath, int threshold) {
        using (Bitmap orig = new Bitmap(srcPath)) {
            int w = orig.Width;
            int h = orig.Height;
            Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(bmp)) {
                g.DrawImage(orig, 0, 0, w, h);
            }

            bool[,] visited = new bool[w, h];
            Queue<Point> q = new Queue<Point>();

            // Seed outer boundary pixels if near white
            for (int x = 0; x < w; x++) {
                if (IsNearWhite(bmp, x, 0, threshold)) { q.Enqueue(new Point(x, 0)); visited[x, 0] = true; }
                if (IsNearWhite(bmp, x, h - 1, threshold)) { q.Enqueue(new Point(x, h - 1)); visited[x, h - 1] = true; }
            }
            for (int y = 0; y < h; y++) {
                if (IsNearWhite(bmp, 0, y, threshold)) { q.Enqueue(new Point(0, y)); visited[0, y] = true; }
                if (IsNearWhite(bmp, w - 1, y, threshold)) { q.Enqueue(new Point(w - 1, y)); visited[w - 1, y] = true; }
            }

            Color transparent = Color.FromArgb(0, 0, 0, 0);
            while (q.Count > 0) {
                Point pt = q.Dequeue();
                bmp.SetPixel(pt.X, pt.Y, transparent);

                int[] dx = { 1, -1, 0, 0 };
                int[] dy = { 0, 0, 1, -1 };
                for (int i = 0; i < 4; i++) {
                    int nx = pt.X + dx[i];
                    int ny = pt.Y + dy[i];
                    if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                        if (!visited[nx, ny] && IsNearWhite(bmp, nx, ny, threshold)) {
                            visited[nx, ny] = true;
                            q.Enqueue(new Point(nx, ny));
                        }
                    }
                }
            }

            // Find tight bounding box of remaining opaque pixels
            int minX = w, maxX = 0, minY = h, maxY = 0;
            for (int y = 0; y < h; y++) {
                for (int x = 0; x < w; x++) {
                    if (bmp.GetPixel(x, y).A > 15) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }

            if (minX > maxX || minY > maxY) {
                minX = 0; maxX = w - 1;
                minY = 0; maxY = h - 1;
            }

            int cropW = maxX - minX + 1;
            int cropH = maxY - minY + 1;
            int size = Math.Max(cropW, cropH);

            // Create a perfectly squared canvas
            using (Bitmap finalBmp = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
                using (Graphics fg = Graphics.FromImage(finalBmp)) {
                    fg.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    fg.SmoothingMode = SmoothingMode.HighQuality;
                    fg.PixelOffsetMode = PixelOffsetMode.HighQuality;

                    int destX = (size - cropW) / 2;
                    int destY = (size - cropH) / 2;
                    Rectangle srcRect = new Rectangle(minX, minY, cropW, cropH);
                    Rectangle destRect = new Rectangle(destX, destY, cropW, cropH);
                    fg.DrawImage(bmp, destRect, srcRect, GraphicsUnit.Pixel);
                }
                finalBmp.Save(destPath, ImageFormat.Png);
            }
            bmp.Dispose();
        }
    }
}
