# FFT check: proves the frequency maths on a PC

[← Back to README](../../README.md)

`fft_check.c` runs **the same frequency-detection code as the bot** (512-sample frame at 16 kHz, Hann window, radix-2 FFT, "steady tone" test, parabolic interpolation) on generated test tones with noise and a DC offset, the way the INMP441 delivers its data.

```bash
gcc -O2 -o fft_check fft_check.c -lm
./fft_check
```

Our result:

```
true      0 Hz -> est  2707.1 Hz tonal=0 level=113     ← noise only: correctly marked "not a steady tone"
true    120 Hz -> est   121.2 Hz tonal=1 level=1426
true    200 Hz -> est   198.8 Hz tonal=1 level=1427
true    300 Hz -> est   301.2 Hz tonal=1 level=1422
true    440 Hz -> est   439.3 Hz tonal=1 level=1409
true   1000 Hz -> est  1000.0 Hz tonal=1 level=1420
true   2500 Hz -> est  2500.1 Hz tonal=1 level=1415
```

Every tone is found within about **1 Hz**.
