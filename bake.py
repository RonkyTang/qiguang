import sys
from PIL import Image
import numpy as np
W=int(sys.argv[1]); a=np.fromfile(sys.argv[2],'f').reshape(-1,W,13); h=a.shape[0];print(a.shape)
alpha=a[:,:,0:1]; layers=a[:,:,1:].reshape(-1,W,4,3)
for i in range(4):
 c=layers[:,:,i].clip(0,6.25);c=(c**.425)*(255/6.25**.425)
 pixels=np.dstack([c,alpha*255]).clip(0,255).round().astype('uint8')
 im=Image.fromarray(pixels);im.save('l'+str(i)+'.webp',quality=94,method=5)
