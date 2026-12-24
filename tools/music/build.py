"""生成全部配乐：python3 tools/music/build.py [曲名…]"""
import subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from engine import SR
from songs import SONGS

OUT = Path(__file__).resolve().parents[2] / 'game/assets/music'


def build(name):
    x = SONGS[name]()
    with tempfile.TemporaryDirectory() as d:
        raw = Path(d) / 'a.raw'
        x.astype('<f4').tofile(raw)
        # 不用两遍响度归一（会随时间改增益，破坏循环），render() 已按平均响度定标。
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', raw,
                        '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '3.5', OUT / f'{name}.ogg'], check=True)
    return name, len(x) / SR


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        for name, seconds in pool.map(build, sys.argv[1:] or SONGS):
            print(f'{name}: {seconds:.3f} s')
