// voice.js - Voice recording module for Time Machine

const Voice = {
  mediaRecorder: null,
  audioChunks: [],
  isRecording: false,

  init() {},

  async startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(stream);
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        this.audioChunks.push(event.data);
      };

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, { type: 'audio/wav' });
        this.uploadAudio(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      this.mediaRecorder.start();
      this.isRecording = true;
      Utils.showToast('开始录音...', 'info');

      // Auto stop after 60 seconds
      setTimeout(() => {
        if (this.isRecording) {
          this.stopRecording();
        }
      }, 60000);

    } catch (error) {
      Utils.showToast('无法访问麦克风', 'error');
    }
  },

  stopRecording() {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
      this.isRecording = false;
      Utils.showToast('录音结束', 'info');
    }
  },

  async uploadAudio(audioBlob) {
    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'voice-recording.wav');
      formData.append('language', 'zh-CN');

      const result = await API.uploadVoice(formData);
      if (result.success) {
        const transcript = result.data.record.transcript;
        if (transcript) {
          // Insert transcript into editor
          const textarea = document.getElementById('editor-content');
          if (textarea) {
            const pos = textarea.selectionStart;
            textarea.value = textarea.value.substring(0, pos) + '\n' + transcript + '\n' + textarea.value.substring(pos);
          }
          Utils.showToast('语音转写完成', 'success');
        } else {
          Utils.showToast('语音上传成功，转写需要配置API', 'info');
        }
      }
    } catch (error) {
      Utils.showToast('语音上传失败', 'error');
    }
  }
};
