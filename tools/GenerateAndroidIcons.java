import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;

public final class GenerateAndroidIcons {
    private static final String[][] DENSITIES = {
        {"mdpi", "48"},
        {"hdpi", "72"},
        {"xhdpi", "96"},
        {"xxhdpi", "144"},
        {"xxxhdpi", "192"}
    };

    public static void main(String[] args) throws Exception {
        Path root = Path.of("android/app/src/main/res");
        BufferedImage source = ImageIO.read(Path.of("public/pwa-512x512.png").toFile());
        BufferedImage foreground = ImageIO.read(Path.of("public/pwa-maskable-512x512.png").toFile());

        for (String[] density : DENSITIES) {
            Path directory = root.resolve("mipmap-" + density[0]);
            Files.createDirectories(directory);
            writeScaled(source, Integer.parseInt(density[1]), directory.resolve("ic_launcher.png"));
            writeScaled(source, Integer.parseInt(density[1]), directory.resolve("ic_launcher_round.png"));
        }

        Path foregroundPath = root.resolve("drawable-nodpi/ic_launcher_foreground.png");
        Files.createDirectories(foregroundPath.getParent());
        ImageIO.write(foreground, "png", foregroundPath.toFile());
    }

    private static void writeScaled(BufferedImage source, int size, Path destination) throws Exception {
        BufferedImage scaled = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = scaled.createGraphics();
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        graphics.drawImage(source, 0, 0, size, size, null);
        graphics.dispose();
        ImageIO.write(scaled, "png", destination.toFile());
    }
}
