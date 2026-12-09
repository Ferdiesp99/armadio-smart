import { writeQrVideo } from './fake-camera';

export const QR_VIDEO = 'test-results/fake-camera/qr-jeans.y4m';

export default function globalSetup() {
  // The QR points to another origin on purpose: labels must work wherever they were printed.
  writeQrVideo(QR_VIDEO, 'https://192.168.1.10:5173/#/box/JE5H');
}
