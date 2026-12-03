import CodeScanner, { decodePixels } from './CodeScanner';
import code from './fixtures/code.json';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react';
test('real QR pixels decode locally without a provider request', async () => {
  const scale = 4,
    border = 4,
    size = (code.rows.length + border * 2) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor(y / scale) - border,
      col = Math.floor(x / scale) - border;
    if (code.rows[row]?.[col] === '1') {
      const i = (y * size + x) * 4;
      pixels[i] = 0;
      pixels[i + 1] = 0;
      pixels[i + 2] = 0;
    }
  }
  expect(await decodePixels(pixels, size, size)).toBe(code.text);
});
test('a blank photo gives no false code', async () => {
  expect(await decodePixels(new Uint8ClampedArray(40 * 40 * 4).fill(255), 40, 40)).toBeNull();
});

test('a stopped pending detector cannot publish or stop a replacement camera', async () => {
  const onCode = jest.fn();
  let resolveDetection;
  const stopFirst = jest.fn(), stopSecond = jest.fn();
  const originalDevices = navigator.mediaDevices;
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: jest.fn()
    .mockResolvedValueOnce({ getTracks: () => [{ stop: stopFirst }] })
    .mockResolvedValueOnce({ getTracks: () => [{ stop: stopSecond }] }) } });
  const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const context = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: jest.fn() });
  const originalDetector = window.BarcodeDetector;
  const detect = jest.fn().mockImplementationOnce(() => new Promise(resolve => { resolveDetection = resolve; }))
    .mockReturnValue(new Promise(() => {}));
  window.BarcodeDetector = class { detect = detect; };
  const { unmount } = render(<CodeScanner onCode={onCode} />);
  Object.defineProperties(screen.getByLabelText('Code scanner camera'), {
    readyState: { configurable: true, value: 2 }, videoWidth: { configurable: true, value: 100 }, videoHeight: { configurable: true, value: 100 }
  });
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Scan with camera' }));
    await waitFor(() => expect(detect).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }));
    fireEvent.click(screen.getByRole('button', { name: 'Scan with camera' }));
    await waitFor(() => expect(detect).toHaveBeenCalledTimes(2));
    await act(async () => { resolveDetection([{ rawValue: 'stale-code' }]); });
    expect(onCode).not.toHaveBeenCalled();
    expect(stopFirst).toHaveBeenCalledTimes(1);
    expect(stopSecond).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Stop camera' })).toBeInTheDocument();
  } finally {
    unmount(); play.mockRestore(); context.mockRestore(); window.BarcodeDetector = originalDetector;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: originalDevices });
  }
});
