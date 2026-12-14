import subprocess
FR='/tmp/trail/frames/'; S='/home/claude/store-update/story/'
MUSIC='/mnt/user-data/uploads/a7a53981-youcanthide2.mp3'
clips=[('club_dance',960,'club'),('club_vip2',1250,'club'),('stad_pitch',1150,'stadium'),('win_ferment',820,'winery'),('bank_vault',720,'bank')]
D=2.3; END=3.5
inputs=[]; fc=[]
for k,(n,cx,ovn) in enumerate(clips):
    x=max(0,min(1920-608,cx-304))
    inputs+=['-framerate','30','-start_number','2','-i',FR+n+'_%04d.jpg']
    fc.append(f'[{k}:v]trim=duration={D},crop=608:1080:{x}:0,scale=1080:1920:flags=lanczos,setsar=1,eq=contrast=1.06:gamma=1.06,fps=30,format=rgba[b{k}]')
n=len(clips)
for k,(nm,cx,ovn) in enumerate(clips):
    inputs+=['-loop','1','-t',str(D),'-i',S+f'ov_{ovn}.png']
    fc.append(f'[{n+k}:v]format=rgba[o{k}]')
    fc.append(f'[b{k}][o{k}]overlay=0:0:shortest=1,format=yuv420p,fade=t=in:st=0:d=0.12,fade=t=out:st={D-0.12:.2f}:d=0.12,setpts=PTS-STARTPTS[v{k}]')
inputs+=['-loop','1','-t',str(END),'-i','/home/claude/store-update/insta/story_1080x1920.jpg']; ke=2*n
fc.append(f'[{ke}:v]fps=30,scale=1080:1920,setsar=1,format=yuv420p,fade=t=in:st=0:d=0.3,setpts=PTS-STARTPTS[v{n}]')
fc.append(''.join(f'[v{i}]' for i in range(n+1))+f'concat=n={n+1}:v=1:a=0[vv]')
total=D*n+END
inputs+=['-ss','70.7','-t',str(total),'-i',MUSIC]
fc.append(f'[{ke+1}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:st=0:d=0.4,afade=t=out:st={total-1.5:.2f}:d=1.5,loudnorm=I=-14:TP=-1.5:LRA=11[aa]')
subprocess.run(['ffmpeg','-v','error','-y']+inputs+['-filter_complex',';'.join(fc),'-map','[vv]','-map','[aa]','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-profile:v','high','-c:a','aac','-b:a','160k','-movflags','+faststart',S+'story_newmissions_1080x1920.mp4'],check=True)
print('total',total)
