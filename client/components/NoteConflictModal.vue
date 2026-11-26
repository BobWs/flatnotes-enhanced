<template>
  <Modal v-model="isVisible" class="px-6 py-4">
    <div class="mb-4 text-xl">Note changed elsewhere</div>
    <div class="mb-6">
      <span class="font-medium">{{ title }}</span> was changed by something
      else after you opened it, for example on another device. Your edits have
      not been saved. Choose what to do with them.
    </div>
    <div class="flex flex-col gap-2">
      <CustomButton
        v-focus
        label="Save my version as a copy"
        :style="'cta'"
        @click="choose('copy')"
      />
      <CustomButton
        label="Overwrite the other change with my version"
        :style="'danger'"
        @click="choose('overwrite')"
      />
      <CustomButton
        label="Discard my edits and load the other version"
        :style="'danger'"
        @click="choose('reload')"
      />
      <CustomButton
        label="Cancel"
        :style="'subtle'"
        @click="isVisible = false"
      />
    </div>
  </Modal>
</template>

<script setup>
import CustomButton from "./CustomButton.vue";
import Modal from "./Modal.vue";

defineProps({
  title: String,
});
const emit = defineEmits(["copy", "overwrite", "reload"]);
const isVisible = defineModel({ type: Boolean });

function choose(choice) {
  isVisible.value = false;
  emit(choice);
}
</script>
