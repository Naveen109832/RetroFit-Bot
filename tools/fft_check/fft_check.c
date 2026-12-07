/* RetroFit Bot - PC check of the frequency (FFT) code used in the firmware.
 * Same algorithm as readFrame() in firmware/RetroFitBot_full: 512 samples at 16 kHz,
 * DC removal, Hann window, radix-2 FFT, steady-tone test (peak > 6x average),
 * parabolic interpolation. Test tones get noise and a DC offset like the INMP441.
 * Build and run:  gcc -O2 -o fft_check fft_check.c -lm  &&  ./fft_check
 */
#include <stdio.h>
#include <math.h>
#include <stdlib.h>
#include <stdint.h>
#define PI 3.14159265358979f
#define N 512
#define SAMPLE_RATE 16000
float vReal[N], vImag[N]; int32_t raw[N];
void fft(float *re, float *im, int n) {
  for (int i = 1, j = 0; i < n; i++) {
    int bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { float t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (int len = 2; len <= n; len <<= 1) {
    float ang = -2 * PI / len, wr = cosf(ang), wi = sinf(ang);
    for (int i = 0; i < n; i += len) {
      float cr = 1, ci = 0;
      for (int k = 0; k < len / 2; k++) {
        int a = i + k, b = i + k + len / 2;
        float tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        float ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}
float magAt(int k){ return sqrtf(vReal[k]*vReal[k]+vImag[k]*vImag[k]); }
float analyse(float *freqHz, int *tonal){
  double mean=0; for(int i=0;i<N;i++){ raw[i]>>=14; mean+=raw[i]; } mean/=N;
  double sum=0;
  for(int i=0;i<N;i++){ float s=raw[i]-mean; sum+=s*s; float w=0.5f-0.5f*cosf(2*PI*i/(N-1)); vReal[i]=s*w; vImag[i]=0; }
  fft(vReal,vImag,N);
  int best=2; float bestMag=0, tot=0;
  for(int k=2;k<N/2;k++){ float m=magAt(k); tot+=m; if(m>bestMag){bestMag=m;best=k;} }
  float avg=tot/(N/2-2);
  *tonal = avg>0 && bestMag>6*avg;
  float delta=0;
  if(best>2 && best<N/2-1){ float a=magAt(best-1), c=magAt(best+1), den=a-2*bestMag+c; if(den!=0) delta=0.5f*(a-c)/den; }
  *freqHz=(best+delta)*SAMPLE_RATE/N;
  return sqrt(sum/N);
}
int main(){
  float freqs[]={0,120,200,300,440,1000,2500};
  for(int f=0;f<7;f++){
    for(int i=0;i<N;i++){
      double s = (freqs[f]>0? 2000*sin(2*M_PI*freqs[f]*i/SAMPLE_RATE):0) + ((rand()/(double)RAND_MAX)-0.5)*400;
      raw[i]=(int32_t)(s*16384.0) + 5000*16384;   // emulate 24-bit left-justified data + DC offset
    }
    float fr; int ton; float lvl=analyse(&fr,&ton);
    printf("true %6.0f Hz -> est %7.1f Hz tonal=%d level=%.0f\n",freqs[f],fr,ton,lvl);
  }
}
