import subprocess
V5 = '/home/claude/breachline/store-art/trailer_v5_1920x1080.mp4'
MUSIC, M0 = '/mnt/user-data/uploads/a7a53981-youcanthide2.mp3', 6.0
BROLL = '/mnt/user-data/uploads/dbe17967-YOU_CANT_HIDE___Photorealisti_942785_981.mp4'
T = '/home/claude/store-update/trailer/'; FR = '/tmp/trail/frames/'
EDL = [('b', BROLL, 8.0), ('v', 0, 54.3), ('i', T + 'c_new.png', 2.4)]
for n in ['club_dance', 'club_vip2', 'stad_pitch', 'stad_suite', 'win_ferment', 'bank_hall', 'bank_vault']:
    EDL.append(('r', n, 2.3))
EDL += [('i', T + 'c_roles.png', 2.4), ('v', 54.35, 5.65)]
t0 = 64.7
OVER = [(T + 'l_club.png', t0, 4.6), (T + 'l_stadium.png', t0 + 4.6, 4.6), (T + 'l_winery.png', t0 + 9.2, 2.3), (T + 'l_bank.png', t0 + 11.5, 4.6)]
inputs, fc = [], []
for k, (v, a, d) in enumerate(EDL):
    if v == 'i':
        inputs += ['-loop', '1', '-t', str(d), '-i', a]
        fc.append(f'[{k}:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st={d-0.4:.2f}:d=0.4,setpts=PTS-STARTPTS[v{k}]')
    elif v == 'r':
        inputs += ['-framerate', '30', '-start_number', '2', '-i', FR + a + '_%04d.jpg']
        fc.append(f'[{k}:v]fps=30,scale=1920:1080,setsar=1,eq=contrast=1.06:gamma=1.06,format=yuv420p,trim=duration={d},fade=t=in:st=0:d=0.15,fade=t=out:st={d-0.15:.2f}:d=0.15,setpts=PTS-STARTPTS[v{k}]')
    elif v == 'b':
        inputs += ['-i', a]
        fc.append(f'[{k}:v]fps=30,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p,trim=duration={d},fade=t=in:st=0:d=0.6,fade=t=out:st={d-0.4:.2f}:d=0.4,setpts=PTS-STARTPTS[v{k}]')
    else:
        inputs += ['-ss', str(a), '-t', str(d), '-i', V5]
        fc.append(f'[{k}:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v{k}]')
n = len(EDL); fc.append(''.join(f'[v{i}]' for i in range(n)) + f'concat=n={n}:v=1:a=0[c0]')
for j, (img, at, ln) in enumerate(OVER):
    inputs += ['-loop', '1', '-t', str(ln), '-i', img]; k = n + j
    fc.append(f'[{k}:v]format=rgba,fade=t=in:st=0:d=0.35:alpha=1,fade=t=out:st={ln-0.35:.2f}:d=0.35:alpha=1,setpts=PTS-STARTPTS+{at}/TB[o{j}]')
    fc.append(f'[c{j}][o{j}]overlay=0:0:eof_action=pass:format=auto[c{j+1}]')
total = sum(d for _, _, d in EDL)
inputs += ['-ss', str(M0), '-t', str(total), '-i', MUSIC]; ka = n + len(OVER)
fc.append(f'[c{len(OVER)}]format=yuv420p[vv]')
fc.append(f'[{ka}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:st=0:d=1.5,afade=t=out:st={total - 2.5:.2f}:d=2.5,loudnorm=I=-16:TP=-1.5:LRA=11[aa]')
out = T + 'trailer_v7_1920x1080.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y'] + inputs + ['-filter_complex', ';'.join(fc), '-map', '[vv]', '-map', '[aa]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], check=True)
print('total', total, out)
