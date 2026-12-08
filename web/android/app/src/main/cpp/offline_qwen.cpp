#include <atomic>
#include <chrono>
#include <cstdint>
#include <jni.h>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
#include "llama.h"

namespace {
std::atomic<bool> cancelled{false};
std::once_flag backend_initialized;
std::unique_ptr<llama_model, decltype(&llama_model_free)> cached_model(nullptr, llama_model_free);
std::string cached_path;

std::string bytes(JNIEnv *env, jbyteArray value) {
    std::string text(env->GetArrayLength(value), '\0');
    env->GetByteArrayRegion(value, 0, static_cast<jsize>(text.size()),
                           reinterpret_cast<jbyte *>(text.data()));
    return text;
}

jbyteArray result(JNIEnv *env, const std::string &text) {
    auto output = env->NewByteArray(static_cast<jsize>(text.size()));
    if (output != nullptr && !text.empty()) {
        env->SetByteArrayRegion(output, 0, static_cast<jsize>(text.size()),
                               reinterpret_cast<const jbyte *>(text.data()));
    }
    return output;
}
}

extern "C" JNIEXPORT void JNICALL
Java_com_carerelay_app_OfflineQwen_reset(JNIEnv *, jclass) {
    cancelled.store(false);
}

extern "C" JNIEXPORT void JNICALL
Java_com_carerelay_app_OfflineQwen_interrupt(JNIEnv *, jclass) {
    cancelled.store(true);
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_carerelay_app_OfflineQwen_draft(JNIEnv *env, jclass, jbyteArray path, jbyteArray input,
                                          jobject progress) {
    try {
        std::call_once(backend_initialized, llama_backend_init);
        const auto model_path = bytes(env, path);
        if (!cached_model || cached_path != model_path) {
            auto model_options = llama_model_default_params();
            model_options.n_gpu_layers = 0;
            model_options.progress_callback = [](float, void *) { return !cancelled.load(); };
            cached_model.reset(llama_model_load_from_file(model_path.c_str(), model_options));
            cached_path = cached_model ? model_path : "";
        }
        if (!cached_model || cancelled.load()) return result(env, "");

        const llama_vocab *vocab = llama_model_get_vocab(cached_model.get());
        auto prompt = bytes(env, input);
        std::vector<llama_token> tokens(640);
        const int count = llama_tokenize(vocab, prompt.data(), static_cast<int>(prompt.size()),
                                         tokens.data(), static_cast<int>(tokens.size()), true, true);
        if (count <= 0 || count > static_cast<int>(tokens.size())) return result(env, "");
        tokens.resize(count);

        auto options = llama_context_default_params();
        options.n_ctx = 768;
        options.n_batch = 640;
        options.n_threads = 4;
        options.n_threads_batch = 4;
        std::unique_ptr<llama_context, decltype(&llama_free)> context(
            llama_init_from_model(cached_model.get(), options), llama_free);
        if (!context) return result(env, "");
        llama_set_abort_callback(context.get(), [](void *) { return cancelled.load(); }, nullptr);
        if (llama_decode(context.get(), llama_batch_get_one(tokens.data(), count)) != 0) return result(env, "");

        std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)> sampler(
            llama_sampler_init_greedy(), llama_sampler_free);
        const auto progress_class = env->GetObjectClass(progress);
        if (!progress_class) return nullptr;
        const auto update = env->GetMethodID(progress_class, "accept", "([B)V");
        if (!update) return nullptr;
        std::string output;
        auto next_update = std::chrono::steady_clock::time_point::min();
        for (int index = 0; index < 96 && !cancelled.load(); index++) {
            llama_token token = llama_sampler_sample(sampler.get(), context.get(), -1);
            if (llama_vocab_is_eog(vocab, token)) break;
            char piece[512];
            const int length = llama_token_to_piece(vocab, token, piece, sizeof(piece), 0, false);
            if (length > 0) {
                output.append(piece, length);
                const auto now = std::chrono::steady_clock::now();
                if (now >= next_update && output.find_first_not_of(" \t\r\n") != std::string::npos) {
                    auto partial = result(env, output);
                    if (!partial) return nullptr;
                    env->CallVoidMethod(progress, update, partial);
                    env->DeleteLocalRef(partial);
                    if (env->ExceptionCheck()) return nullptr;
                    next_update = now + std::chrono::milliseconds(80);
                }
            }
            if (llama_decode(context.get(), llama_batch_get_one(&token, 1)) != 0) break;
        }
        return result(env, cancelled.load() ? "" : output);
    } catch (...) {
        return result(env, "");
    }
}
