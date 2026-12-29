// compila pares GLSL con el compilador de Intel (iris, sin tarjeta) y escribe sus cuentas
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl32.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static const char*cur;
static void cb(GLenum s,GLenum t,GLuint i,GLenum sev,GLsizei n,const GLchar*m,const void*u){ printf("%s | %s\n",cur,m); }
static char*lee(const char*b,const char*e){char p[512];snprintf(p,512,"%s.%s",b,e);FILE*f=fopen(p,"rb");if(!f){printf("falta %s\n",p);exit(1);}fseek(f,0,2);long n=ftell(f);rewind(f);char*s=calloc(n+1,1);fread(s,1,n,f);fclose(f);return s;}
int main(int c,char**v){
 EGLDisplay d=((PFNEGLGETPLATFORMDISPLAYEXTPROC)eglGetProcAddress("eglGetPlatformDisplayEXT"))(EGL_PLATFORM_SURFACELESS_MESA,EGL_DEFAULT_DISPLAY,0);
 if(!eglInitialize(d,0,0)){printf("egl %x\n",eglGetError());return 1;} eglBindAPI(EGL_OPENGL_ES_API);
 EGLint a[]={EGL_CONTEXT_MAJOR_VERSION,3,EGL_CONTEXT_MINOR_VERSION,2,EGL_CONTEXT_OPENGL_DEBUG,EGL_TRUE,EGL_NONE};
 EGLContext x=eglCreateContext(d,EGL_NO_CONFIG_KHR,EGL_NO_CONTEXT,a);eglMakeCurrent(d,EGL_NO_SURFACE,EGL_NO_SURFACE,x);
 printf("# %s\n",glGetString(GL_RENDERER));glEnable(GL_DEBUG_OUTPUT);glEnable(GL_DEBUG_OUTPUT_SYNCHRONOUS);glDebugMessageCallback(cb,0);glDebugMessageControl(GL_DONT_CARE,GL_DONT_CARE,GL_DONT_CARE,0,0,GL_TRUE);
 for(int i=1;i<c;i++){cur=v[i];GLuint p=glCreateProgram();GLenum T[2]={GL_VERTEX_SHADER,GL_FRAGMENT_SHADER};const char*E[2]={"vert","frag"};
  for(int k=0;k<2;k++){GLuint s=glCreateShader(T[k]);const char*t=lee(v[i],E[k]);glShaderSource(s,1,&t,0);glCompileShader(s);GLint ok;glGetShaderiv(s,GL_COMPILE_STATUS,&ok);if(!ok){char l[2000];glGetShaderInfoLog(s,2000,0,l);printf("%s ERROR %s\n",v[i],l);}glAttachShader(p,s);}
  glLinkProgram(p);GLint ok;glGetProgramiv(p,GL_LINK_STATUS,&ok);if(!ok){char l[2000];glGetProgramInfoLog(p,2000,0,l);printf("%s LINK %s\n",v[i],l);}
  glUseProgram(p);fflush(stdout);}
 return 0;}
