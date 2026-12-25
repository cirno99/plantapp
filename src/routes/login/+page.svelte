<script lang="ts">
	import type { PageProps } from './$types';
	import Icon from '#lib/components/Icon.svelte';

	let { data }: PageProps = $props();
	let passcode = $state('');
	let error = $state('');
	let submitting = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (submitting) return;
		submitting = true;
		error = '';
		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ passcode })
			});
			const json = (await res.json().catch(() => ({ ok: false, error: '请求失败' }))) as {
				ok: boolean;
				error?: string;
			};
			if (!json.ok) {
				error = json.error ?? '访问口令不正确。';
				return;
			}
			window.location.href = data.redirectTo;
		} catch {
			error = '网络似乎断开了，请稍后再试。';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head><title>进入花园 · 花间</title></svelte:head>

<div class="login-wrap">
	<div class="login-card">
		<div class="login-mark" aria-hidden="true">
			<Icon name="flower" size={30} />
		</div>
		<p class="eyebrow">私有花园</p>
		<h1 class="display-title text-2xl mt-1">输入访问口令</h1>
		{#if data.authRequired}
			<p class="text-sm muted mt-2 leading-relaxed">
				这个花园实例开启了访问口令保护。输入管理员设置的口令后，就可以继续赏花、专注与采收。
			</p>
			<form class="mt-4 space-y-3" onsubmit={submit}>
				<label class="block">
					<span class="text-xs font-semibold muted">访问口令</span>
					<input
						class="login-input mt-1"
						type="password"
						bind:value={passcode}
						autocomplete="current-password"
						placeholder="请输入口令"
						required
					/>
				</label>
				{#if error}
					<p class="text-xs" style="color:#9c3d3d" role="alert">{error}</p>
				{/if}
				<button class="btn btn-primary w-full" type="submit" disabled={submitting || !passcode.trim()}>
					<Icon name="lock" size={16} />
					{submitting ? '正在验证…' : '进入花园'}
				</button>
			</form>
		{:else}
			<p class="text-sm muted mt-2 leading-relaxed">当前实例没有开启访问口令，可以直接进入花园。</p>
			<a href={data.redirectTo} class="btn btn-primary w-full mt-4">进入花园</a>
		{/if}
	</div>
</div>

<style>
	.login-wrap {
		min-height: 70vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.5rem 0;
	}
	.login-card {
		width: 100%;
		max-width: 24rem;
		padding: 1.6rem;
		border-radius: 26px;
		background: rgba(255, 253, 247, 0.94);
		border: 1px solid rgba(88, 110, 78, 0.14);
		box-shadow: var(--shadow-soft);
	}
	.login-mark {
		width: 3.2rem;
		height: 3.2rem;
		border-radius: 18px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: #e3efdd;
		color: #46713d;
		margin-bottom: 0.9rem;
	}
	.login-input {
		width: 100%;
		padding: 0.65rem 0.85rem;
		border-radius: 14px;
		border: 1px solid rgba(88, 110, 78, 0.22);
		background: #fffdf7;
		font-size: 0.9rem;
		outline: none;
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
	}
	.login-input:focus {
		border-color: #7da76b;
		box-shadow: 0 0 0 3px rgba(125, 167, 107, 0.18);
	}
</style>
