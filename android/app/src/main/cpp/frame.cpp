#include <jni.h>
#include <node.h>
#include <string>
#include <vector>
#include <cstdlib>

extern "C" JNIEXPORT jint JNICALL
Java_cinema_frame_mobile_MainActivity_runServer(JNIEnv* env, jclass, jstring root) {
    const char* data = env->GetStringUTFChars(root, nullptr);
    std::string dir(data);
    env->ReleaseStringUTFChars(root, data);
    setenv("FRAME_DATA", dir.c_str(), 1);
    setenv("HOST", "127.0.0.1", 1);
    setenv("PORT", "17865", 1);
    setenv("NODE_ENV", "production", 1);
    std::string command("node\0", 5);
    command += dir + "/runtime/frame.cjs";
    std::vector<char> buffer(command.begin(), command.end());
    buffer.push_back(0);
    char* args[] = {buffer.data(), buffer.data()+5, nullptr};
    return node::Start(2, args);
}
