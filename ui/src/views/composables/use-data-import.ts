import type { Scheme } from '@/types';
import { apiErrorMessage, buildBaseApiUrl } from '@/utils/api';
import { isJsonObject } from '@/utils/json';
import { axiosInstance } from '@halo-dev/api-client';
import { Dialog, Toast } from '@halo-dev/components';
import { useQueryClient } from '@tanstack/vue-query';
import { useFileDialog } from '@vueuse/core';
import { watch, type Ref } from 'vue';

export function useDataImport(scheme: Ref<Scheme | undefined>) {
  const queryClient = useQueryClient();

  const { files, open, reset } = useFileDialog({
    multiple: false,
    accept: '.json,application/json',
  });

  watch(
    () => files.value,
    () => {
      const file = files.value?.item(0);
      const selectedScheme = scheme.value;
      if (!file || !selectedScheme) return;

      const reader = new FileReader();
      reader.onload = async (e) => {
        const content = e.target?.result?.toString();

        if (!content?.trim()) {
          Toast.warning('文件内容为空');
          return;
        }

        let data: unknown;
        try {
          data = JSON.parse(content);
        } catch {
          Toast.error('JSON 文件格式错误，请检查文件内容');
          return;
        }

        if (!isJsonObject(data)) {
          Toast.error('导入内容必须是 JSON 对象');
          return;
        }

        const { group, version, kind } = selectedScheme.groupVersionKind;

        if (kind !== data.kind || [group, version].filter(Boolean).join('/') !== data.apiVersion) {
          Toast.warning('导入的数据与当前模型不匹配');
          return;
        }

        const metadata = isJsonObject(data.metadata) ? data.metadata : undefined;
        const recordName = typeof metadata?.name === 'string' ? metadata.name : '';
        const baseUrl = buildBaseApiUrl(selectedScheme);

        let originData: unknown = undefined;
        if (recordName) {
          try {
            originData = (await axiosInstance.get(`${baseUrl}/${encodeURIComponent(recordName)}`))
              .data;
          } catch {
            // Record does not exist yet; proceed with creation.
          }
        }

        if (originData && recordName) {
          Dialog.warning({
            title: '数据已存在',
            description: `记录「${recordName}」已存在，是否覆盖更新？`,
            onConfirm: async () => {
              try {
                await axiosInstance.put(`${baseUrl}/${encodeURIComponent(recordName)}`, data);
                Toast.success('更新成功');
                void queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
              } catch (error) {
                Toast.error(apiErrorMessage(error, '更新失败'));
              }
            },
          });
        } else {
          try {
            await axiosInstance.post(baseUrl, data);
            Toast.success('导入成功');
            void queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
          } catch (error) {
            Toast.error(apiErrorMessage(error, '导入失败'));
          }
        }
      };
      reader.onerror = () => {
        Toast.error('读取文件失败');
      };
      reader.onloadend = () => {
        reset();
      };
      reader.readAsText(file);
    }
  );

  return { open };
}
