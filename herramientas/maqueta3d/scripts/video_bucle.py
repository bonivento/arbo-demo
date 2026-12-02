# Convierte un clip (cámara fija) en un BUCLE sin salto: descarta el arranque y funde el final con el principio. Sin audio.
# Uso: video_bucle.py entrada.mp4 salida.mp4 [inicio=3.0] [fin=10.0] [fundido=1.5] [crf=19]
import sys, subprocess, imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
ent, sal = sys.argv[1], sys.argv[2]; ini = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0; fin = float(sys.argv[4]) if len(sys.argv) > 4 else 10.0
d = float(sys.argv[5]) if len(sys.argv) > 5 else 1.5; crf = sys.argv[6] if len(sys.argv) > 6 else '19'
L = fin - ini
fc = (f"[0:v]trim=start={ini + d}:end={fin},setpts=PTS-STARTPTS[main];[0:v]trim=start={ini}:end={ini + d},setpts=PTS-STARTPTS[head];"
      f"[main][head]xfade=transition=fade:duration={d}:offset={L - 2 * d},format=yuv420p[out]")
subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', ent, '-filter_complex', fc, '-map', '[out]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-movflags', '+faststart', '-r', '24', sal], check=True)
print('→', sal, f'(bucle de {L - d:.1f} s)')
